import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseServer'
import { assertAdmin } from '@/lib/apiSecurity'
import { isETagFresh, jsonWithETag, serverCache } from '@/lib/serverCache'

export async function GET(request: Request) {
  try {
    await assertAdmin(request)

    const cacheKey = 'dashboard:admin:summary'
    const cachedEntry = serverCache.getEntry<any>(cacheKey)
    if (cachedEntry && cachedEntry.expiresAt > Date.now() && isETagFresh(request, cachedEntry.etag)) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: cachedEntry.etag,
          'Cache-Control': 'private, no-cache, max-age=15',
        },
      })
    }

    const { value: payload, etag } = await serverCache.getOrSet(
      cacheKey,
      async () => {

    const todayKey = new Date().toISOString().split('T')[0]
    const startOfMonth = new Date()
    startOfMonth.setDate(1)
    startOfMonth.setHours(0, 0, 0, 0)

    // 1. Fetch raw data safely with individual fallbacks
    let assessments: any[] = []
    let doctorProfiles: any[] = []
    let consultations: any[] = []
    let payments: any[] = []
    let providerPayouts: any[] = []
    let ledger: any[] = []
    let recentCons: any[] = []
    let totalPatientsCount = 0
    let activePatientsCount = 0
    let totalDoctorsCount = 0

    // 1. Fetch raw data in parallel with Promise.allSettled
    const [
      assessmentsResult,
      doctorProfilesResult,
      consultationsResult,
      paymentsResult,
      payoutsResult,
      ledgerResult,
    ] = await Promise.allSettled([
      // 1. Assessments
      Promise.all([
        supabaseAdmin
          .from('health_assessments')
          .select('patient_id', { count: 'exact', head: true }),
        supabaseAdmin
          .from('health_assessments')
          .select('patient_id', { count: 'exact', head: true })
          .or('consultation_fee_paid.eq.true,booking_date.not.is.null,membership_tier.not.is.null'),
        supabaseAdmin
          .from('health_assessments')
          .select('patient_id, is_eligible, consultation_fee_paid, booking_date, booking_time, membership_tier, created_at')
          .order('created_at', { ascending: false })
          .limit(1000)
      ]),
      // 2. Doctor Profiles
      Promise.all([
        supabaseAdmin
          .from('doctor_profiles')
          .select('id', { count: 'exact', head: true }),
        supabaseAdmin
          .from('doctor_profiles')
          .select('id, full_name, last_seen_at')
          .limit(1000)
      ]),
      // 3. Consultations
      supabaseAdmin
        .from('doctor_consultations')
        .select('id, patient_id, doctor_id, status, is_completed, booking_date, booking_time, created_at')
        .order('created_at', { ascending: false })
        .limit(1000),
      // 4. Payments
      supabaseAdmin
        .from('payment_transactions')
        .select('id, amount, status, payment_type, membership_tier, created_at')
        .order('created_at', { ascending: false })
        .limit(1000),
      // 5. Payouts
      supabaseAdmin
        .from('provider_payouts')
        .select('payout_amount, payout_status')
        .limit(1000),
      // 6. Ledger
      supabaseAdmin
        .from('wallet_ledger_transactions')
        .select('amount, transaction_type, status, created_at')
        .eq('transaction_type', 'CONSULTATION_CREDIT')
        .eq('status', 'SUCCESS')
        .order('created_at', { ascending: false })
        .limit(1000),
    ])

    if (assessmentsResult.status === 'fulfilled') {
      const [{ count: totalCount }, { count: activeCount }, { data }] = assessmentsResult.value
      totalPatientsCount = totalCount || 0
      activePatientsCount = activeCount || 0
      assessments = data || []
    }

    if (doctorProfilesResult.status === 'fulfilled') {
      const [{ count }, { data }] = doctorProfilesResult.value
      totalDoctorsCount = count || 0
      doctorProfiles = data || []
    }

    if (consultationsResult.status === 'fulfilled') {
      consultations = consultationsResult.value.data || []
      recentCons = (consultations || []).slice(0, 12)
    }

    if (paymentsResult.status === 'fulfilled') {
      payments = paymentsResult.value.data || []
    }

    if (payoutsResult.status === 'fulfilled') {
      providerPayouts = payoutsResult.value.data || []
    }

    if (ledgerResult.status === 'fulfilled') {
      ledger = ledgerResult.value.data || []
    }

    // 2. Calculate Stats
    const activePatients = activePatientsCount || assessments.filter((p: any) => p.consultation_fee_paid || p.booking_date || p.membership_tier).length
    const totalDoctors = totalDoctorsCount || doctorProfiles.length
    const doctorsOnline = doctorProfiles.filter((doc: any) => {
      if (!doc.last_seen_at) return false
      return Date.now() - new Date(doc.last_seen_at).getTime() <= 5 * 60 * 1000
    }).length

    const scheduledStatuses = ['scheduled', 'calling', 'attended']
    const completedStatuses = ['approved', 'rejected', 'completed']
    const cancelledStatuses = ['cancelled', 'cancelled_by_doctor', 'cancelled_by_patient']
    const pendingStatuses = ['scheduled', 'calling', 'attended', 'pending']

    const todaysConsultations = consultations.filter((c: any) => c.booking_date === todayKey).length
    const activeVideoCalls = consultations.filter((c: any) => c.status === 'calling').length
    const completedConsultations = consultations.filter((c: any) => completedStatuses.includes(String(c.status || '').toLowerCase())).length
    const pendingConsultations = consultations.filter((c: any) => pendingStatuses.includes(String(c.status || '').toLowerCase())).length
    const missedConsultations = consultations.filter((c: any) => String(c.status || '').toLowerCase() === 'missed_by_patient').length
    const cancelledConsultations = consultations.filter((c: any) => cancelledStatuses.includes(String(c.status || '').toLowerCase())).length
    const patientsWaiting = consultations.filter((c: any) => c.status === 'scheduled' && !c.doctor_id).length

    // Dynamic Revenue Calculation
    const isSuccess = (p: any) => ['success', 'paid', 'captured', 'completed'].includes(String(p?.status || '').toLowerCase().trim())
    
    let txnRevenue = 0
    payments.forEach((p: any) => {
      if (isSuccess(p)) {
        txnRevenue += Number(p.amount) || 0
      }
    })

    let assessRevenue = 0
    assessments.forEach((a: any) => {
      if (a.consultation_fee_paid) assessRevenue += 350
      if (a.membership_tier) {
        const duration = parseInt(String(a.membership_tier)) || 1
        assessRevenue += duration * 1999
      }
    })

    const monthlyRevenue = Math.max(txnRevenue, assessRevenue)

    const completedDoctorConsultsCount = consultations.filter((c: any) => completedStatuses.includes(String(c.status || '').toLowerCase()) || c.is_completed).length
    const totalProviderCost = Math.max(
      ledger.reduce((sum: number, tx: any) => sum + Number(tx.amount || 0), 0),
      completedDoctorConsultsCount * 300
    )

    const platformEarnings = Math.max(monthlyRevenue - totalProviderCost, 0)

    const pendingPayouts = providerPayouts
      .filter((p: any) => ['pending', 'processing'].includes(String(p.payout_status || '').toLowerCase()))
      .reduce((sum: number, p: any) => sum + Number(p.payout_amount || 0), 0)

    const goldMembers = assessments.filter((p: any) => String(p.membership_tier || '').toLowerCase().includes('gold')).length
    const silverMembers = assessments.filter((p: any) => String(p.membership_tier || '').toLowerCase().includes('silver')).length

    // 3. Fetch profiles and doctor names to enrich recentActivities
    const recentPatientIds = Array.from(new Set(recentCons.map((c: any) => c.patient_id).filter(Boolean)))
    const recentDoctorIds = Array.from(new Set(recentCons.map((c: any) => c.doctor_id).filter(Boolean)))

    let patientMap = new Map()
    let doctorMap = new Map()

    try {
      const [patientNamesRes, doctorNamesRes] = await Promise.all([
        recentPatientIds.length ? supabaseAdmin.from('profiles').select('id, first_name, last_name, email').in('id', recentPatientIds) : Promise.resolve({ data: [] }),
        recentDoctorIds.length ? supabaseAdmin.from('doctor_profiles').select('id, full_name').in('id', recentDoctorIds) : Promise.resolve({ data: [] })
      ])
      patientMap = new Map((patientNamesRes.data || []).map((p: any) => [p.id, `${p.first_name || ''} ${p.last_name || ''}`.trim() || p.email]))
      doctorMap = new Map((doctorNamesRes.data || []).map((d: any) => [d.id, d.full_name]))
    } catch {}

    const recentActivities = [
      ...recentCons.map((c: any) => {
        const pName = patientMap.get(c.patient_id) || 'Patient'
        const dName = doctorMap.get(c.doctor_id) || 'Doctor'
        return {
          id: `consultation-${c.id}`,
          at: c.created_at,
          title: c.status === 'approved' || c.status === 'rejected' || c.status === 'completed' ? 'Doctor completed consultation' : c.status?.includes('cancelled') ? 'Appointment cancellation' : 'Patient booking',
          detail: `${pName} with ${dName}${c.booking_date ? ` on ${c.booking_date}` : ''}`,
          tone: c.status?.includes('cancelled') ? 'red' : completedStatuses.includes(String(c.status || '').toLowerCase()) ? 'green' : 'orange',
        }
      }),
      ...payments.slice(0, 10).map((payment: any) => ({
        id: `payment-${payment.id}`,
        at: payment.created_at,
        title: String(payment.payment_type || '').includes('membership') ? 'Membership purchase' : Number(payment.amount || 0) < 0 ? 'Refund issued' : 'Payment received',
        detail: `${payment.membership_tier || payment.payment_type || 'Payment'} · ₹${Number(payment.amount || 0).toLocaleString('en-IN')}`,
        tone: Number(payment.amount || 0) < 0 ? 'red' : String(payment.payment_type || '').includes('membership') ? 'blue' : 'green',
      }))
    ]
      .filter(act => act.at)
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 12)

    const formatDayKeyIST = (dateInput: string | Date) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(dateInput))

    const formatShortDay = (dateKey: string) =>
      new Date(`${dateKey}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })

    const last14Days = Array.from({ length: 14 }, (_, index) => {
      const date = new Date()
      date.setDate(date.getDate() - (13 - index))
      return formatDayKeyIST(date)
    })

    const last30Days = Array.from({ length: 30 }, (_, index) => {
      const date = new Date()
      date.setDate(date.getDate() - (29 - index))
      return formatDayKeyIST(date)
    })

    const successfulPayments = payments.filter((p: any) =>
      ['success', 'paid'].includes(String(p.status || '').toLowerCase()) && p.created_at
    )

    const revenueOverview = last14Days.map((day) => ({
      day: formatShortDay(day),
      dateKey: day,
      revenue: successfulPayments
        .filter((p: any) => formatDayKeyIST(p.created_at) === day)
        .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0),
    }))

    const dailyConsultations = last14Days.map((day) => ({
      day: formatShortDay(day),
      dateKey: day,
      consultations: consultations.filter((c: any) => {
        const key = c.booking_date || (c.created_at ? formatDayKeyIST(c.created_at) : '')
        return key === day
      }).length,
    }))

    const tierCounts = {
      pack90: 0,
      plan5m: 0,
      plan3m: 0,
      plan1m: 0,
      none: 0,
    }
    for (const a of assessments) {
      const tier = String(a.membership_tier || '').toLowerCase()
      if (/90-day|guided wellness/.test(tier)) tierCounts.pack90 += 1
      else if (/5\s*-?\s*month|transformation/.test(tier)) tierCounts.plan5m += 1
      else if (/3\s*-?\s*month|metabolic reset/.test(tier)) tierCounts.plan3m += 1
      else if (/1\s*-?\s*month|introduction/.test(tier)) tierCounts.plan1m += 1
      else tierCounts.none += 1
    }

    const membershipDistribution = [
      { name: '90-Day Coaching Pack', value: tierCounts.pack90, color: '#0D9488' },
      { name: '3-Month Metabolic Reset', value: tierCounts.plan3m, color: '#0F172A' },
      { name: '5-Month Transformation', value: tierCounts.plan5m, color: '#C4622D' },
      { name: '1-Month Introduction', value: tierCounts.plan1m, color: '#0284C7' },
      { name: 'Not Selected', value: tierCounts.none, color: '#CBD5E1' },
    ].filter((item) => item.value > 0)

    const consultationStatus = [
      { name: 'Completed', value: completedConsultations, color: '#0D9488' },
      { name: 'Pending / Scheduled', value: pendingConsultations, color: '#D97706' },
      { name: 'Missed', value: missedConsultations, color: '#DC2626' },
      { name: 'Cancelled', value: cancelledConsultations, color: '#94A3B8' },
    ].filter((item) => item.value > 0)

    const doctorWorkloadMap = new Map<string, number>()
    for (const c of consultations) {
      if (!c.doctor_id) continue
      doctorWorkloadMap.set(c.doctor_id, (doctorWorkloadMap.get(c.doctor_id) || 0) + 1)
    }
    const allDoctorNames = new Map<string, string>(
      doctorProfiles.map((d: any) => [d.id, d.full_name || `Dr. ${String(d.id).slice(0, 6)}`])
    )
    const doctorWorkload = Array.from(
      new Set([...doctorProfiles.map((d: any) => d.id), ...doctorWorkloadMap.keys()])
    )
      .map((docId) => ({
        name: allDoctorNames.get(docId) || doctorMap.get(docId) || `Dr. ${String(docId).slice(0, 6)}`,
        consultations: doctorWorkloadMap.get(docId) || 0,
      }))
      .filter((d) => d.consultations > 0)
      .sort((a, b) => b.consultations - a.consultations)
      .slice(0, 8)

    const patientGrowth = last30Days.map((day) => ({
      day: formatShortDay(day),
      patients: assessments.filter(
        (a: any) => a.created_at && formatDayKeyIST(a.created_at) <= day
      ).length,
    }))

    const revenueVsPayout = last14Days.map((day) => ({
      day: formatShortDay(day),
      revenue: successfulPayments
        .filter((p: any) => formatDayKeyIST(p.created_at) === day)
        .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0),
      payouts: ledger
        .filter((tx: any) => tx.created_at && formatDayKeyIST(tx.created_at) === day)
        .reduce((sum: number, tx: any) => sum + Number(tx.amount || 0), 0),
    }))

    return {
      summary: {
        totalPatients: totalPatientsCount || assessments.length,
        activePatients,
        totalDoctors,
        doctorsOnline,
        todaysConsultations,
        activeVideoCalls,
        completedConsultations,
        pendingConsultations,
        missedConsultations,
        cancelledConsultations,
        patientsWaiting,
        monthlyRevenue,
        platformEarnings,
        pendingPayouts,
        goldMembers,
        silverMembers
      },
      charts: {
        revenueOverview,
        dailyConsultations,
        membershipDistribution,
        consultationStatus,
        doctorWorkload,
        patientGrowth,
        revenueVsPayout,
      },
      recentActivities
    }
      },
      30000,
      ['dashboard:admin'],
      300000
    )

    return jsonWithETag(payload, etag, request, { maxAgeSec: 15 })
  } catch (err: unknown) {
    console.error("API Error in GET /api/admin/dashboard:", err)
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    const status = message === 'Forbidden' ? 403 : (message === 'Unauthorized' ? 401 : 500)
    return NextResponse.json({ error: message }, { status })
  }
}
