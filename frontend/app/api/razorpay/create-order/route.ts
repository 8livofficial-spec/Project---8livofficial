import { NextResponse } from 'next/server'
import { getAuthenticatedPatient } from '@/lib/appointmentAvailability'
import { APP_CONFIG } from '@/lib/appConfig'
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from '@/lib/authSecurity'
import { getAuthoritativeSubscriptionPricing } from '@/lib/subscriptionService'
import { supabaseAdmin } from '@/lib/supabaseServer'
import { getMembershipValidity } from '@/lib/membershipServer'
import { buildRazorpayOrderMetadata, getRazorpayClient, getRazorpayKeyId } from '@/lib/payments/razorpayServer'
import { getCommercialRules } from '@/lib/commercialRulesServer'

const INELIGIBLE_PACK_ID = '90000000-0000-4000-8000-000000000090'

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const body = await request.json().catch(() => ({}))
    const paymentType = body?.paymentType ? String(body.paymentType) : 'standard'
    const currency = String(body?.currency || 'INR').toUpperCase()
    const requestedReceipt = body?.receipt ? String(body.receipt).trim() : ''
    const receipt = requestedReceipt || `rcpt_${Date.now().toString().slice(-8)}_${Math.random().toString(36).slice(2, 6)}`
    const keyId = getRazorpayKeyId()

    const patient = await getAuthenticatedPatient(request)
    const isPatientAuth = !('error' in patient) && Boolean(patient?.user?.id)

    if (!isPatientAuth && (paymentType === 'consultation' || paymentType === 'membership' || paymentType === 'combined')) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in to continue.' }, { status: 401 })
    }

    const rateKey = isPatientAuth ? `razorpay_order:${ip}:${patient.user.id}` : `razorpay_order:${ip}`
    const rate = await checkRateLimitAsync(rateKey, APP_CONFIG.rateLimits.booking)
    if (!rate.allowed) return rateLimitResponse(rate.retryAfter || 60, rate.message)

    if (paymentType === 'consultation' && isPatientAuth) {
      const membership = await getMembershipValidity(patient.user.id)
      if (membership.active) {
        return NextResponse.json({
          error: 'Your treatment program membership includes consultations at INR 0. No fee is required.',
          alreadyCovered: true,
        }, { status: 409 })
      }

      const [{ data: assessment }, { data: existingTxn }, { data: existingConsultation }] = await Promise.all([
        supabaseAdmin
          .from('health_assessments')
          .select('consultation_fee_paid')
          .eq('patient_id', patient.user.id)
          .maybeSingle(),
        supabaseAdmin
          .from('payment_transactions')
          .select('id')
          .eq('patient_id', patient.user.id)
          .eq('payment_type', 'consultation')
          .in('status', ['success', 'paid'])
          .limit(1)
          .maybeSingle(),
        supabaseAdmin
          .from('doctor_consultations')
          .select('id, status')
          .eq('patient_id', patient.user.id)
          .in('status', ['scheduled', 'calling', 'attended', 'approved', 'completed'])
          .limit(1)
          .maybeSingle(),
      ])

      if (assessment?.consultation_fee_paid || existingTxn || existingConsultation) {
        return NextResponse.json({
          error: 'Consultation fee has already been paid for this account.',
          alreadyPaid: true,
        }, { status: 409 })
      }
    } else if ((paymentType === 'membership' || paymentType === 'combined') && isPatientAuth) {
      const membership = await getMembershipValidity(patient.user.id)
      if (membership.active && membership.expiresAt) {
        const daysRemaining = Math.ceil((new Date(membership.expiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
        const requestedPlanId = body?.planId ? String(body.planId).trim() : ''
        const { data: activeSub } = await supabaseAdmin
          .from('subscriptions')
          .select('plan_id, program_name')
          .eq('patient_id', patient.user.id)
          .eq('status', 'ACTIVE')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        const isSwitchingPlan = Boolean(
          requestedPlanId && (
            (activeSub?.plan_id && activeSub.plan_id !== requestedPlanId) ||
            (!activeSub?.plan_id && requestedPlanId === '90000000-0000-4000-8000-000000000090' && activeSub?.program_name !== '90-Day Guided Wellness Pack')
          )
        )
        if (daysRemaining > 14 && !isSwitchingPlan) {
          return NextResponse.json({
            error: `You already have an active treatment program (valid for ${daysRemaining} more days). Renewal is unlocked within 14 days of expiry.`,
            alreadyActive: true,
            daysRemaining,
          }, { status: 409 })
        }
      }
    }

    const planId = body?.planId ? String(body.planId).trim() : undefined
    const rawDuration = Number(body?.durationMonths)
    const lookupKey = planId || (rawDuration > 0 ? rawDuration : 1)
    const isStandardOrder = paymentType === 'standard'

    const commercialRules = await getCommercialRules()
    const dynamicConsultationFee = commercialRules.consultationFee || 350

    let amount = isStandardOrder ? Number(body?.amount) / 100 : dynamicConsultationFee
    let selectedPricing: any = null

    if (isStandardOrder && !Number.isFinite(Number(body?.amount))) {
      return NextResponse.json({ error: 'Amount is required in paise.' }, { status: 400 })
    } else if (paymentType === 'membership' || paymentType === 'combined') {
      selectedPricing = await getAuthoritativeSubscriptionPricing(lookupKey, '8liv', isPatientAuth ? patient.user.id : undefined)
      // Statutory 18% GST added during payment for each membership plan
      amount = selectedPricing.totalWithGst || Math.round(selectedPricing.finalPrice * 1.18)
    }

    const amountInPaise = isStandardOrder ? Math.round(Number(body.amount)) : Math.round(amount * 100)
    if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
      return NextResponse.json({ error: 'Amount must be at least 100 paise.' }, { status: 400 })
    }

    try {
      const razorpay = getRazorpayClient()
      const order = await razorpay.orders.create({
        amount: amountInPaise,
        currency,
        receipt,
        notes: {
          patientId: isPatientAuth ? patient.user.id : 'guest',
          paymentType,
          planId: selectedPricing?.planId || planId || '',
          durationMonths: selectedPricing?.durationMonths || rawDuration || 1,
          basePrice: selectedPricing?.finalPrice || amount,
          gstRate: '18%',
          gstAmount: selectedPricing?.gstAmount || Math.round((selectedPricing?.finalPrice || amount) * 0.18),
          totalWithGst: amount,
        },
      })

      const pendingMetadata = buildRazorpayOrderMetadata({
        orderId: order.id,
        receipt: order.receipt,
        paymentType,
        planId: selectedPricing?.planId || planId || '',
        durationMonths: selectedPricing?.durationMonths || rawDuration || 1,
        basePrice: selectedPricing?.finalPrice || amount,
        gstRate: '18%',
        gstAmount: selectedPricing?.gstAmount || Math.round((selectedPricing?.finalPrice || amount) * 0.18),
        totalWithGst: amount,
      })

      if (isPatientAuth) {
        const { error: pendingTxnError } = await supabaseAdmin
          .from('payment_transactions')
          .upsert({
            patient_id: patient.user.id,
            amount: Number(order.amount || amountInPaise) / 100,
            currency: order.currency || currency,
            payment_method: 'razorpay',
            payment_provider: 'razorpay',
            transaction_id: order.id,
            status: 'pending',
            membership_tier: selectedPricing?.programName || null,
            payment_type: paymentType,
            metadata: pendingMetadata,
          }, { onConflict: 'transaction_id' })

        if (pendingTxnError) {
          console.error('[Razorpay] Failed to record pending order:', pendingTxnError.message)
          return NextResponse.json({ error: 'Failed to initialize payment tracking.' }, { status: 500 })
        }
      }

      return NextResponse.json({
        id: order.id,
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt,
        key: keyId,
        isMock: false,
      })
    } catch (razorpayErr: any) {
      const statusCode = Number(razorpayErr?.statusCode || razorpayErr?.error?.statusCode || 500)
      const isAuthError = statusCode === 401 || statusCode === 403
      console.error('[Razorpay] Order creation failed:', razorpayErr?.error?.description || razorpayErr.message)

      return NextResponse.json({
        error: isAuthError
          ? 'Payment gateway authentication failed. Please verify Razorpay API keys in production environment settings.'
          : (razorpayErr?.error?.description || razorpayErr?.message || 'Failed to create Razorpay order.'),
        code: isAuthError ? 'AUTH_FAILED' : 'PAYMENT_GATEWAY_ERROR',
      }, { status: isAuthError ? 401 : 500 })
    }
  } catch (err: any) {
    console.error('Error creating Razorpay order:', err)
    return NextResponse.json({ error: err.message || 'Failed to initialize payment.' }, { status: 500 })
  }
}
