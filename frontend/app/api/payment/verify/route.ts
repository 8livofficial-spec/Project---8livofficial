import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseServer'
import { EmailService } from '@/lib/emailService'
import { WhatsAppNotificationService } from '@/lib/whatsapp/whatsappNotificationService'
import { updatePatientJourneyState } from '@/lib/patientJourneyServer'
import { assignMembershipCareTeam } from '@/lib/smartAssignmentEngine'
import { assertPatientOrAssignedProvider } from '@/lib/apiSecurity'
import { APP_CONFIG } from '@/lib/appConfig'
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from '@/lib/authSecurity'
import { activateSubscriptionForPatient, getAuthoritativeSubscriptionPricing } from '@/lib/subscriptionService'
import { findRazorpayTransaction, verifyRazorpayPaymentSignature } from '@/lib/payments/razorpayServer'
import { invalidatePatientApiDashboardCache } from '@/lib/patientDashboardCache'
import { getCommercialRules } from '@/lib/commercialRulesServer'

export async function POST(request: Request) {
  const ip = getClientIp(request)

  try {
    const body = await request.json()
    const {
      patientId,
      paymentType,
      membershipTier,
      shippingState,
      amount,
      paymentMethod,
      metadata = {},
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = body

    const orderId = String(razorpay_order_id || body?.order_id || '')
    const paymentId = String(razorpay_payment_id || body?.payment_id || '')
    const signature = String(razorpay_signature || body?.signature || '')

    if (!orderId || !paymentId || !signature) {
      return NextResponse.json({ error: 'Missing required payment details' }, { status: 400 })
    }

    // 1. Rate Limiting
    const rate = await checkRateLimitAsync(`payment_verify:${ip}:${patientId || orderId}`, APP_CONFIG.rateLimits.paymentVerify)
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfter || 60, rate.message)
    }

    // 2. Signature Verification
    if (!verifyRazorpayPaymentSignature({
      orderId: String(orderId),
      paymentId: String(paymentId),
      signature: String(signature),
    })) {
      return NextResponse.json({ error: 'Invalid payment signature. Verification failed.' }, { status: 400 })
    }

    if (!patientId && !paymentType) {
      return NextResponse.json({
        success: true,
        transaction_id: paymentId,
        order_id: orderId,
        message: 'Payment verified successfully',
      })
    }

    if (!patientId || !paymentType) {
      return NextResponse.json({ error: 'Missing patient payment context' }, { status: 400 })
    }

    // 3. Authorization for app-specific patient payment workflows
    await assertPatientOrAssignedProvider(request, patientId)

    // 4. Cryptographic Order Binding & Validation
    const existingTxn = await findRazorpayTransaction(String(razorpay_payment_id), String(razorpay_order_id))
    if (!existingTxn) {
      return NextResponse.json({ error: 'Order not found in transaction registry. Verification rejected.' }, { status: 400 })
    }

    // Security Binding 1: Prevent IDOR (order must belong to this patient)
    if (existingTxn.patient_id && existingTxn.patient_id !== patientId) {
      return NextResponse.json({ error: 'Unauthorized: Order does not belong to this patient.' }, { status: 403 })
    }

    // Security Binding 2: Prevent Payment Type Substitution (e.g. ₹1 standard order activating a membership)
    const isMembershipLike = (t?: string) => t === 'membership' || t === 'combined'
    const isPaymentTypeCompatible = existingTxn.payment_type === paymentType || 
      (isMembershipLike(existingTxn.payment_type) && isMembershipLike(paymentType))

    if (existingTxn.payment_type && !isPaymentTypeCompatible) {
      return NextResponse.json({
        error: `Invalid payment type. Order was created for ${existingTxn.payment_type}, cannot verify as ${paymentType}.`
      }, { status: 400 })
    }

    if (existingTxn.status === 'success') {
      return NextResponse.json({
        success: true,
        transaction_id: razorpay_payment_id,
        already_processed: true,
        message: 'Payment has already been successfully verified and processed.'
      })
    }

    const planId = body?.planId || (metadata as any)?.planId || (existingTxn.metadata as any)?.planId || undefined
    const rawDuration = Number(body?.durationMonths || (metadata as any)?.durationMonths || (existingTxn.metadata as any)?.durationMonths || (membershipTier ? parseInt(String(membershipTier)) : 1) || 1)
    const durationMonths = rawDuration > 0 ? rawDuration : 1
    
    // Resolve authoritative plan and price from database
    const pricing = await getAuthoritativeSubscriptionPricing(planId || durationMonths)
    const programName = pricing.programName

    // Security Binding 3: Verify paid amount matches authoritative pricing
    let expectedMinAmount = 0
    if (paymentType === 'consultation') {
      const commercialRules = await getCommercialRules()
      expectedMinAmount = commercialRules.consultationFee || 350
    } else if (paymentType === 'membership' || paymentType === 'combined') {
      expectedMinAmount = pricing.finalPrice
    }

    const orderRecordedAmount = Number(existingTxn.amount || 0)
    if (expectedMinAmount > 0 && orderRecordedAmount < expectedMinAmount) {
      return NextResponse.json({
        error: `Price tampering detected. Order amount (INR ${orderRecordedAmount}) is less than required plan price (INR ${expectedMinAmount}).`,
      }, { status: 400 })
    }

    // 5. Atomic Update based on Payment Type
    if (paymentType === 'consultation') {
      const { data: existingAssessment } = await supabaseAdmin
        .from('health_assessments')
        .select('consultation_fee_paid')
        .eq('patient_id', patientId)
        .maybeSingle()

      if (existingAssessment?.consultation_fee_paid) {
        return NextResponse.json({
          success: true,
          transaction_id: razorpay_payment_id,
          already_processed: true,
          message: 'Consultation fee has already been verified and applied to this account.'
        })
      }

      const { error } = await supabaseAdmin
        .from('health_assessments')
        .update({ consultation_fee_paid: true })
        .eq('patient_id', patientId)

      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    } else if (paymentType === 'membership' || paymentType === 'combined') {
      const { error } = await supabaseAdmin
        .from('health_assessments')
        .update({
          consultation_fee_paid: paymentType === 'combined' ? true : undefined,
          membership_tier: programName,
          shipping_state: shippingState || '',
          onboarding_completed: true,
          current_journey_step: 'DASHBOARD',
        })
        .eq('patient_id', patientId)

      if (error) return NextResponse.json({ error: error.message }, { status: 500 })

      // Activate duration-based subscription and provision monthly treatment cycles
      await activateSubscriptionForPatient({
        patientId,
        planId: pricing.planId,
        durationMonths: pricing.durationMonths,
        paymentTransactionId: razorpay_payment_id,
        paidAmount: amount || pricing.finalPrice,
        metadata: {
          ...metadata,
          planId: pricing.planId,
          planName: pricing.programName,
        },
      })
    }

    // 6. Save or Update Transaction as SUCCESS
    const txnPayload = {
      patient_id: patientId,
      amount: amount || 0,
      currency: 'INR',
      payment_method: paymentMethod || 'upi',
      payment_provider: 'razorpay',
      transaction_id: razorpay_payment_id,
      status: 'success',
      membership_tier: programName,
      payment_type: paymentType,
      metadata: {
        ...metadata,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        recorded_at: new Date().toISOString(),
      },
    }

    const txnQuery = existingTxn?.id
      ? supabaseAdmin
          .from('payment_transactions')
          .update(txnPayload)
          .eq('id', existingTxn.id)
      : supabaseAdmin
          .from('payment_transactions')
          .upsert(txnPayload, { onConflict: 'transaction_id' })

    const { error: txnError } = await txnQuery

    if (txnError) {
      console.error('Failed to record verified payment transaction:', txnError.message)
      return NextResponse.json({ error: 'Failed to record transaction log' }, { status: 500 })
    }

    // 7. Add Notification
    await supabaseAdmin
      .from('patient_notifications')
      .insert({
        patient_id: patientId,
        type: 'billing',
        title: 'Payment Verified',
        message: `Your payment of INR ${amount || 0} has been verified successfully (Txn: ${razorpay_payment_id}).`,
        is_read: false,
      })

    // 8. Update Patient Journey State
    if (paymentType === 'consultation') {
      await updatePatientJourneyState(patientId, {
        assessmentStatus: 'COMPLETED',
        consultationPaymentStatus: 'PAID',
        appointmentStatus: 'NOT_BOOKED',
        consultationStatus: 'PENDING',
        membershipStatus: 'NOT_SELECTED',
        dashboardAccess: false,
        firstConsultationCompleted: false,
        onboardingCompleted: false,
        appointmentType: 'INITIAL_CONSULTATION',
        currentJourneyStep: 'INITIAL_CONSULTATION_PAYMENT',
        paymentId: razorpay_payment_id,
        lastCompletedStep: 'CONSULTATION_PAYMENT',
      })
    } else if (paymentType === 'membership' || paymentType === 'combined') {
      await updatePatientJourneyState(patientId, {
        membershipStatus: 'ACTIVE',
        dashboardAccess: true,
        firstConsultationCompleted: true,
        onboardingCompleted: true,
        currentJourneyStep: 'DASHBOARD',
        paymentId: razorpay_payment_id,
        lastCompletedStep: 'MEMBERSHIP_PAYMENT',
      })
    }

    invalidatePatientApiDashboardCache(patientId)

    Promise.resolve().then(async () => {
      // Send receipts and assign care team after the payment response is durable.
      try {
      const [{ data: userData }, { data: profile }] = await Promise.all([
        supabaseAdmin.auth.admin.getUserById(patientId),
        supabaseAdmin
          .from('profiles')
          .select('first_name, last_name, display_id, phone_number')
          .eq('id', patientId)
          .maybeSingle(),
      ])

      const patientEmail = userData?.user?.email
      const patientPhone = profile?.phone_number || (userData?.user as any)?.phone
      const patientName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ')
        || profile?.display_id
        || patientEmail?.split('@')[0]
        || 'there'

      if (patientEmail) {
        await EmailService.sendPaymentReceipt({
          email: patientEmail,
          name: patientName,
          patientId,
          amount: amount || 0,
          paymentId: razorpay_payment_id,
          paymentMethod: paymentMethod || 'upi',
          paymentType,
          paymentDate: new Date().toISOString(),
        })

        if (paymentType === 'membership' || paymentType === 'combined') {
          await EmailService.sendMembershipActivated({
            email: patientEmail,
            name: patientName,
            patientId,
            planName: programName,
            amount: amount || 0,
            paymentId: razorpay_payment_id,
          })
        }
      }

      if (patientPhone) {
        if (paymentType === 'consultation') {
          WhatsAppNotificationService.sendConsultationPayment(patientPhone, {
            patientName,
            amount: amount || 350,
            paymentId: razorpay_payment_id,
            description: 'Doctor Video Consultation',
          }).catch(waErr => console.warn('[WhatsApp] Consultation payment dispatch notice:', waErr))
        } else if (paymentType === 'membership') {
          WhatsAppNotificationService.sendMembershipReceipt(patientPhone, {
            patientName,
            amount: amount || pricing.finalPrice,
            paymentId: razorpay_payment_id,
            planName: programName,
          }).catch(waErr => console.warn('[WhatsApp] Membership receipt dispatch notice:', waErr))
        } else if (paymentType === 'combined') {
          // Send distinct membership receipt and consultation payment confirmation
          WhatsAppNotificationService.sendMembershipReceipt(patientPhone, {
            patientName,
            amount: (amount && amount > 350) ? amount - 350 : pricing.finalPrice,
            paymentId: `${razorpay_payment_id}_m`,
            planName: programName,
          }).catch(waErr => console.warn('[WhatsApp] Combined membership receipt notice:', waErr))

          WhatsAppNotificationService.sendConsultationPayment(patientPhone, {
            patientName,
            amount: 350,
            paymentId: `${razorpay_payment_id}_c`,
            description: 'Doctor Video Consultation',
          }).catch(waErr => console.warn('[WhatsApp] Combined consultation payment notice:', waErr))
        }
      }
      } catch (notificationError) {
        console.error('Failed to send payment notifications:', notificationError)
      }

      if (paymentType === 'membership' || paymentType === 'combined') {
        try {
          await assignMembershipCareTeam(patientId, programName)
          invalidatePatientApiDashboardCache(patientId)
        } catch (assignmentError) {
          console.error('Smart care team assignment error in verification:', assignmentError)
          await supabaseAdmin
            .from('patient_notifications')
            .insert({
              patient_id: patientId,
              type: 'care_team',
              title: 'Care team assignment pending',
              message: 'Your membership is active. We are finalizing your care team assignment and will notify you shortly.',
              is_read: false,
            })
        }
      }
    })

    return NextResponse.json({ success: true, transaction_id: razorpay_payment_id })
  } catch (err: any) {
    console.error('API Error in /api/payment/verify:', err)
    const status = err.message === 'Forbidden' ? 403 : (err.message === 'Unauthorized' ? 401 : 500)
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status })
  }
}
