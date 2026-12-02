import { supabaseAdmin } from './supabaseServer'
import { randomUUID } from 'crypto'
import { emitNotificationEvent } from './notificationDispatcher'
import {
  computeLocalEndOfDayUtc,
  DEFAULT_USER_TIMEZONE,
  formatDateInTimeZone,
  resolveSubscriptionBounds,
} from './subscriptionExpiry'

export interface TreatmentPlanRecord {
  id: string
  tenant_id: string
  name: string
  duration_months: number
  base_price: number
  renewal_price?: number
  first_time_price?: number
  discount_percentage: number
  discount_amount: number
  final_price: number
  currency: string
  description: string | null
  features: string[]
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'
  display_order: number
  valid_from: string | null
  valid_until: string | null
  metadata: Record<string, unknown>
  created_at?: string
  updated_at?: string
}

export type SubscriptionPricing = {
  planId?: string
  durationMonths: number
  programName: string
  baseMonthlyPrice: number
  originalPrice: number
  discountPercentage: number
  discountAmount: number
  finalPrice: number
  gstRate: number
  gstAmount: number
  totalWithGst: number
  currency: string
  description?: string | null
  features?: string[]
  metadata?: Record<string, unknown>
}

export const DEFAULT_BASE_MONTHLY_RATE = 1820.00
export const STATUTORY_GST_RATE = 0.18 // 18% GST

// Authoritative 8Liv Clinical Membership Plans
export const SEED_PLANS: TreatmentPlanRecord[] = [
  {
    id: 'seed-plan-1m',
    tenant_id: '8liv',
    name: '1-Month Trial Plan',
    duration_months: 1,
    base_price: 1820.00,
    renewal_price: 1820.00,
    first_time_price: 1470.00,
    discount_percentage: 19.23,
    discount_amount: 350.00,
    final_price: 1470.00,
    currency: 'INR',
    description: '1-month trial plan for new users. Exactly 3 consultations included (1 with Doctor, 1 with Nutritionist, 1 with Fitness Coach).',
    features: [
      '1 Doctor Video Telehealth Consultation',
      '1 Clinical Dietitian Indian Meal Calibration',
      '1 Fitness Coach Movement Coaching Session',
      'Official CDSCO Digital E-Prescription in Portal',
      'Personalized Indian Diet Plan (Roti, Dal, Sabzi)',
      'Daily In-App Food & Water Log Tracking',
      'Prescriptions fulfilled at your preferred pharmacy',
    ],
    status: 'ACTIVE',
    display_order: 1,
    valid_from: null,
    valid_until: null,
    metadata: {
      is_trial: true,
      max_consultations: {
        doctor: 1,
        dietitian: 1,
        fitness_coach: 1,
      },
      total_consultations: 3,
      tag: 'New User Trial',
    },
  },
  {
    id: 'seed-plan-3m',
    tenant_id: '8liv',
    name: '3-Month Metabolic Reset',
    duration_months: 3,
    base_price: 5460.00,
    renewal_price: 5460.00,
    first_time_price: 4900.00,
    discount_percentage: 10.26,
    discount_amount: 560.00,
    final_price: 4900.00,
    currency: 'INR',
    description: '3 months of structured clinical metabolic care with recurring doctor reviews and continuous dietitian support.',
    features: [
      'Multi-Cycle Doctor Follow-ups & Dosage Reviews',
      'Dedicated Clinical Dietitian Support Throughout',
      'Progressive Muscle-Defense Resistance Routines',
      'Continuous Metabolic Telemetry Monitoring',
      'Direct In-App Care Team Messaging',
      'Official Digital E-Prescription Renewals',
      'Prescriptions fulfilled at your preferred pharmacy',
    ],
    status: 'ACTIVE',
    display_order: 2,
    valid_from: null,
    valid_until: null,
    metadata: {
      is_trial: false,
      max_consultations: {
        doctor: 3,
        dietitian: 3,
        fitness_coach: 3,
      },
      total_consultations: 9,
      tag: 'Recommended Habit Cycle',
    },
  },
  {
    id: 'seed-plan-5m',
    tenant_id: '8liv',
    name: '5-Month Transformation',
    duration_months: 5,
    base_price: 9100.00,
    renewal_price: 9100.00,
    first_time_price: 8225.00,
    discount_percentage: 9.62,
    discount_amount: 875.00,
    final_price: 8225.00,
    currency: 'INR',
    description: 'Complete 5-month sustained weight reduction program designed to lock in metabolic health and prevent weight regain.',
    features: [
      'Full 5-Month Physician-Supervised Protocol',
      'Bi-Weekly Biomarker & Clinical Review Cycles',
      'Dynamic Macro & Indian Meal Progression Strategy',
      'Guided Gym & Home Resistance Routines',
      'Long-Term Weight Regain Defense Protocol',
      'Priority Patient Support & Care Team Access',
      'Prescriptions fulfilled at your preferred pharmacy',
    ],
    status: 'ACTIVE',
    display_order: 3,
    valid_from: null,
    valid_until: null,
    metadata: {
      is_trial: false,
      max_consultations: {
        doctor: 5,
        dietitian: 5,
        fitness_coach: 5,
      },
      total_consultations: 15,
      tag: 'Best Long-Term Value',
    },
  },
  {
    id: '90000000-0000-4000-8000-000000000090',
    tenant_id: '8liv',
    name: '90-Day Guided Wellness Pack',
    duration_months: 3,
    base_price: 5254,
    renewal_price: 5254,
    first_time_price: 5254,
    discount_percentage: 0,
    discount_amount: 0,
    final_price: 5254,
    currency: 'INR',
    description: 'A supportive 90-day wellness plan with nutrition and fitness coaching after your doctor consultation.',
    features: [
      'Doctor consultation is not included in this pack',
    ],
    status: 'ACTIVE',
    display_order: 90,
    valid_from: null,
    valid_until: null,
    metadata: {
      is_ineligible_patient_pack: true,
      display_price_includes_gst: true,
      duration_days: 90,
      max_consultations: { doctor: 0, dietitian: 3, fitness_coach: 3 },
      total_consultations: 6,
      tag: '90-Day Coaching Pack',
    },
  },
]

export function computePlanPricing(
  basePrice: number,
  discountPercentage: number,
  durationMonths: number,
  isFirstTime = true,
  explicitOfferPrice?: number
) {
  const base = Math.max(0, Number(basePrice) || 0)
  const duration = Math.max(1, Number(durationMonths) || 1)

  let discountPct = 0
  let discountAmount = 0
  let finalPrice = base

  if (isFirstTime) {
    if (explicitOfferPrice !== undefined && explicitOfferPrice > 0 && explicitOfferPrice <= base) {
      finalPrice = explicitOfferPrice
      discountAmount = Math.max(0, base - finalPrice)
      discountPct = base > 0 ? Math.round((discountAmount / base) * 100) : 0
    } else {
      discountPct = Math.min(100, Math.max(0, Number(discountPercentage) || 0))
      discountAmount = Math.round((base * discountPct) / 100)
      finalPrice = Math.max(0, base - discountAmount)
    }
  }

  const gstAmount = Math.round(finalPrice * STATUTORY_GST_RATE)
  const totalWithGst = finalPrice + gstAmount
  const monthlyEquivalent = Math.round(finalPrice / duration)

  return {
    basePrice: base,
    renewalPrice: base,
    firstTimePrice: isFirstTime ? finalPrice : (explicitOfferPrice && explicitOfferPrice > 0 ? explicitOfferPrice : Math.max(0, base - Math.round((base * (Number(discountPercentage) || 0)) / 100))),
    discountPercentage: discountPct,
    discountAmount,
    finalPrice,
    gstRate: STATUTORY_GST_RATE,
    gstAmount,
    totalWithGst,
    monthlyEquivalent,
    durationMonths: duration,
    isFirstTimeOffer: isFirstTime && discountAmount > 0,
  }
}

/**
 * Determine if a patient is eligible for the first-time introductory plan offer.
 * Eligible (true): The patient has 0 prior successful membership/plan payments and no active/past subscription.
 * Returning (false): The patient has previously purchased at least 1 membership/plan.
 * Note: Initial ₹350 consultation fee does NOT disqualify the patient.
 */
export async function isFirstTimeSubscriber(patientId?: string | null): Promise<boolean> {
  if (!patientId) return true

  try {
    // 1. Check successful payment transactions for membership or combined plan
    const { count: txnCount, error: txnErr } = await supabaseAdmin
      .from('payment_transactions')
      .select('id', { count: 'exact', head: true })
      .eq('patient_id', patientId)
      .in('payment_type', ['membership', 'combined'])
      .in('status', ['success', 'paid'])

    if (!txnErr && typeof txnCount === 'number' && txnCount > 0) {
      return false
    }

    // 2. Check if subscriptions table has any provisioned subscription
    const { count: subCount, error: subErr } = await supabaseAdmin
      .from('subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('patient_id', patientId)
      .in('status', ['ACTIVE', 'EXPIRED', 'COMPLETED', 'CANCELLED'])

    if (!subErr && typeof subCount === 'number' && subCount > 0) {
      return false
    }
  } catch (err) {
    console.warn('[isFirstTimeSubscriber] check error:', err)
  }

  return true
}

let activePlansCache: { data: TreatmentPlanRecord[]; expiresAt: number } | null = null

export function invalidateTreatmentPlansCache() {
  activePlansCache = null
}

/**
 * Fetch all active treatment plans from the database with in-memory caching.
 * Falls back to seed plans if table is not yet migrated.
 */
export async function getActiveTreatmentPlans(tenantId = '8liv'): Promise<TreatmentPlanRecord[]> {
  const nowMs = Date.now()
  if (activePlansCache && activePlansCache.expiresAt > nowMs) {
    return activePlansCache.data
  }

  try {
    const now = new Date().toISOString()
    const { data, error } = await supabaseAdmin
      .from('treatment_plans')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('status', 'ACTIVE')
      .order('display_order', { ascending: true })

    if (!error && data && data.length > 0) {
      // Filter validity window if configured
      const filtered = data.filter((plan: TreatmentPlanRecord) => {
        if (plan.valid_from && new Date(plan.valid_from).toISOString() > now) return false
        if (plan.valid_until && new Date(plan.valid_until).toISOString() < now) return false
        return true
      })
      const coachingPack = SEED_PLANS.find((plan) => plan.id === '90000000-0000-4000-8000-000000000090')
      if (coachingPack && !filtered.some((plan) => plan.id === coachingPack.id)) {
        const { data: existingPackRow } = await supabaseAdmin
          .from('treatment_plans')
          .select('id, status')
          .eq('tenant_id', tenantId)
          .eq('id', coachingPack.id)
          .maybeSingle()
        // Only inject seed 90-day pack if it has never been seeded in DB; respect INACTIVE/ARCHIVED from Admin
        if (!existingPackRow) {
          filtered.push(coachingPack)
        }
      }
      activePlansCache = { data: filtered, expiresAt: nowMs + 60_000 }
      return filtered
    }
  } catch (err) {
    console.warn('[subscriptionService] Error fetching treatment_plans from DB:', err)
  }

  activePlansCache = { data: SEED_PLANS, expiresAt: nowMs + 60_000 }
  return SEED_PLANS
}

/**
 * Fetch plan by ID from database
 */
export async function getTreatmentPlanById(planId: string, tenantId = '8liv'): Promise<TreatmentPlanRecord | null> {
  try {
    const { data, error } = await supabaseAdmin
      .from('treatment_plans')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('id', planId)
      .maybeSingle()

    if (!error && data) return data
  } catch (err) {
    console.warn('[subscriptionService] Error fetching plan by ID:', err)
  }

  // Fallback to seed
  return SEED_PLANS.find(p => p.id === planId) || null
}

/**
 * Fetch plan by duration from database
 */
export async function getTreatmentPlanByDuration(durationMonths: number, tenantId = '8liv'): Promise<TreatmentPlanRecord | null> {
  try {
    const { data, error } = await supabaseAdmin
      .from('treatment_plans')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('duration_months', durationMonths)
      .eq('status', 'ACTIVE')
      .neq('id', '90000000-0000-4000-8000-000000000090')
      .order('display_order', { ascending: true })
      .limit(1)
      .maybeSingle()

    if (!error && data && !data.metadata?.is_ineligible_patient_pack) return data
  } catch (err) {
    console.warn('[subscriptionService] Error fetching plan by duration:', err)
  }

  return SEED_PLANS.find(p => p.duration_months === durationMonths && !p.metadata?.is_ineligible_patient_pack) || null
}

/**
 * Authoritative Server-Side Pricing Lookup
 * Patient/frontend cannot tamper with amount; backend resolves active plan or duration from database.
 */
export async function getAuthoritativeSubscriptionPricing(
  planIdOrDuration: string | number,
  tenantId = '8liv',
  patientId?: string
): Promise<SubscriptionPricing> {
  let plan: TreatmentPlanRecord | null = null

  if (typeof planIdOrDuration === 'string' && planIdOrDuration.length > 0) {
    // Try by plan ID
    plan = await getTreatmentPlanById(planIdOrDuration, tenantId)
    // If not found by ID, maybe it's a numeric string like "10"
    if (!plan && !isNaN(Number(planIdOrDuration))) {
      plan = await getTreatmentPlanByDuration(Number(planIdOrDuration), tenantId)
    }
  } else if (typeof planIdOrDuration === 'number' && planIdOrDuration > 0) {
    plan = await getTreatmentPlanByDuration(planIdOrDuration, tenantId)
  }

  const isFirstTime = await isFirstTimeSubscriber(patientId)

  if (plan) {
    const calc = computePlanPricing(
      plan.base_price,
      plan.discount_percentage,
      plan.duration_months,
      isFirstTime,
      plan.final_price
    )
    return {
      planId: plan.id,
      durationMonths: plan.duration_months,
      programName: plan.name,
      baseMonthlyPrice: Math.round(plan.base_price / plan.duration_months),
      originalPrice: calc.basePrice,
      discountPercentage: calc.discountPercentage,
      discountAmount: calc.discountAmount,
      finalPrice: calc.finalPrice,
      gstRate: calc.gstRate,
      gstAmount: calc.gstAmount,
      totalWithGst: calc.totalWithGst,
      currency: plan.currency || 'INR',
      description: plan.description,
      features: plan.features,
      metadata: {
        ...(plan.metadata || {}),
        isFirstTimeOffer: calc.isFirstTimeOffer,
        renewalPrice: calc.renewalPrice,
        firstTimePrice: calc.firstTimePrice,
      },
    }
  }

  // Generic dynamic calculation if custom duration passed without explicit plan
  const duration = typeof planIdOrDuration === 'number' ? planIdOrDuration : (Number(planIdOrDuration) || 1)
  const basePrice = duration * DEFAULT_BASE_MONTHLY_RATE
  const calc = computePlanPricing(basePrice, 0, duration, isFirstTime)

  return {
    durationMonths: duration,
    programName: `${duration} Month Treatment Program`,
    baseMonthlyPrice: DEFAULT_BASE_MONTHLY_RATE,
    originalPrice: calc.basePrice,
    discountPercentage: 0,
    discountAmount: 0,
    finalPrice: calc.finalPrice,
    gstRate: calc.gstRate,
    gstAmount: calc.gstAmount,
    totalWithGst: calc.totalWithGst,
    currency: 'INR',
    metadata: {
      isFirstTimeOffer: false,
      renewalPrice: calc.basePrice,
      firstTimePrice: calc.basePrice,
    },
  }
}

const quotaCache = new Map<string, { data: any; expiresAt: number }>()

export function invalidatePatientQuotaCache(patientId?: string) {
  if (patientId) {
    for (const key of Array.from(quotaCache.keys())) {
      if (key.startsWith(`${patientId}:`)) {
        quotaCache.delete(key)
      }
    }
  } else {
    quotaCache.clear()
  }
}

/**
 * Checks whether a patient has remaining consultation quota for a specific specialist role:
 * - 'doctor'
 * - 'dietitian' / 'nutritionist'
 * - 'fitness_coach' / 'trainer'
 * 
 * Rules:
 * - Default 1-Month: 1 Doctor, 1 Dietitian, 1 Fitness Coach (3 Total)
 * - Default 3-Month: 3 Doctor, 3 Dietitian, 3 Fitness Coach (9 Total)
 * - Default 5-Month: 5 Doctor, 5 Dietitian, 5 Fitness Coach (15 Total)
 * - Admin-configurable: Any custom quota set by Admin in treatment_plans.metadata.max_consultations
 */
export async function checkPatientConsultationQuota(
  patientId: string,
  role: 'doctor' | 'dietitian' | 'fitness_coach' | 'trainer' | 'nutritionist'
): Promise<{
  allowed: boolean
  maxAllowed: number
  usedCount: number
  remaining: number
  durationMonths: number
  isTrial: boolean
  planName: string
  reason?: string
}> {
  const normalizedRole = (role === 'nutritionist' ? 'dietitian' : (role === 'trainer' ? 'fitness_coach' : role)) as 'doctor' | 'dietitian' | 'fitness_coach'
  const cacheKey = `${patientId}:${normalizedRole}`
  const now = Date.now()

  const cached = quotaCache.get(cacheKey)
  if (cached && cached.expiresAt > now) {
    return cached.data
  }

  try {
    // 1. Fetch subscription details and counts in parallel for optimal speed
    const isDoctor = normalizedRole === 'doctor'
    const staffRoles = normalizedRole === 'dietitian' ? ['dietitian', 'nutritionist'] : ['fitness_coach', 'trainer']

    const [subRes, txnRes, consultCountRes] = await Promise.all([
      supabaseAdmin
        .from('subscriptions')
        .select('*, treatment_plans(*)')
        .eq('patient_id', patientId)
        .eq('status', 'ACTIVE')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from('payment_transactions')
        .select('metadata, plan_name_snapshot, created_at, membership_tier')
        .eq('patient_id', patientId)
        .in('payment_type', ['membership', 'combined'])
        .in('status', ['success', 'paid'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      isDoctor
        ? supabaseAdmin
            .from('doctor_consultations')
            .select('id, appointment_type, created_at')
            .eq('patient_id', patientId)
            .in('status', ['scheduled', 'calling', 'attended', 'approved', 'completed'])
        : supabaseAdmin
            .from('staff_consultations')
            .select('id, staff_role, created_at')
            .eq('patient_id', patientId)
            .in('staff_role', staffRoles)
            .in('status', ['scheduled', 'calling', 'attended', 'completed'])
    ])

    const sub = subRes.data
    const txn = txnRes.data

    // Real-time expiry check: if a subscription row exists, verify it has not lapsed past ends_at/end_date
    if (sub) {
      const bounds = resolveSubscriptionBounds(sub)
      if (!bounds.isActive) {
        const expiredPlanName = sub.treatment_plans?.name || sub.program_name || 'Treatment Plan'
        const expiredDuration = Number(sub.treatment_plans?.duration_months || sub.duration_months || 1)
        const result = {
          allowed: false,
          maxAllowed: 0,
          usedCount: 0,
          remaining: 0,
          durationMonths: expiredDuration,
          isTrial: expiredDuration === 1,
          planName: expiredPlanName,
          reason: `Your ${expiredPlanName} has expired. Please upgrade or continue with the same pack to schedule additional sessions.`,
        }
        quotaCache.set(cacheKey, { data: result, expiresAt: now + 10_000 })
        return result
      }
    }

    const membershipStartDate = sub?.starts_at || sub?.start_date || txn?.created_at
    const membershipStartMs = membershipStartDate ? new Date(membershipStartDate).getTime() : 0

    let usedCount = 0
    if (isDoctor) {
      const docList = (consultCountRes.data as Array<{ id: string; appointment_type?: string | null; created_at: string }>) || []
      const followUpConsults = docList.filter(c => {
        const type = String(c.appointment_type || '').toUpperCase()
        // The initial consultation was paid separately and must never be counted against membership follow-up quotas
        if (type.includes('INITIAL')) return false
        if (type.includes('FOLLOW_UP') || type.includes('CARE_PLAN')) return true
        if (membershipStartMs > 0 && new Date(c.created_at).getTime() < (membershipStartMs - 60_000)) {
          return false
        }
        return true
      })
      usedCount = followUpConsults.length
    } else {
      const staffList = (consultCountRes.data as Array<{ id: string; created_at: string }>) || []
      const validStaffConsults = membershipStartMs > 0
        ? staffList.filter(c => new Date(c.created_at).getTime() >= (membershipStartMs - 60_000))
        : staffList
      usedCount = validStaffConsults.length
    }

    const subPlanName = sub?.treatment_plans?.name || sub?.program_name || txn?.membership_tier || txn?.plan_name_snapshot || ''
    const matchedSeedPlan = SEED_PLANS.find(
      (p) =>
        (sub?.plan_id && p.id === sub.plan_id) ||
        (subPlanName && p.name.toLowerCase() === String(subPlanName).toLowerCase()) ||
        (/90-day|guided wellness/i.test(String(subPlanName)) && p.id === '90000000-0000-4000-8000-000000000090')
    )

    const planMetadata = (sub?.treatment_plans?.metadata || matchedSeedPlan?.metadata || txn?.metadata || {}) as Record<string, any>
    const planName = subPlanName || matchedSeedPlan?.name || '1 Month'
    const durationMonths = Number(
      sub?.treatment_plans?.duration_months ||
      sub?.duration_months ||
      matchedSeedPlan?.duration_months ||
      txn?.metadata?.durationMonths ||
      txn?.metadata?.duration_months ||
      1
    )

    const isTrial = Boolean(planMetadata?.is_trial || durationMonths === 1 || /trial/i.test(planName))

    // Dynamically retrieve configured quota for this role or fall back to duration
    const configuredRoleQuotas = planMetadata?.max_consultations as Record<string, number> | undefined
    let maxConsultationsForRole = 1

    if (configuredRoleQuotas && typeof configuredRoleQuotas[normalizedRole] === 'number') {
      maxConsultationsForRole = Math.max(0, configuredRoleQuotas[normalizedRole])
    } else {
      // Default: 1 for trial / 1M, otherwise equal to durationMonths (e.g. 3 for 3M, 5 for 5M)
      maxConsultationsForRole = isTrial ? 1 : Math.max(1, durationMonths)
    }

    const roleDisplay = isDoctor ? 'Doctor' : (normalizedRole === 'dietitian' ? 'Clinical Dietitian' : 'Fitness Coach')

    const remaining = Math.max(0, maxConsultationsForRole - usedCount)

    if (usedCount >= maxConsultationsForRole) {
      const result = {
        allowed: false,
        maxAllowed: maxConsultationsForRole,
        usedCount,
        remaining: 0,
        durationMonths,
        isTrial,
        planName,
        reason: `Your ${planName} includes ${maxConsultationsForRole} ${roleDisplay} Consultation(s), which have already been scheduled or completed. Please upgrade or renew your treatment plan to schedule additional sessions.`,
      }
      quotaCache.set(cacheKey, { data: result, expiresAt: now + 10_000 })
      return result
    }

    const result = {
      allowed: true,
      maxAllowed: maxConsultationsForRole,
      usedCount,
      remaining,
      durationMonths,
      isTrial,
      planName,
    }
    quotaCache.set(cacheKey, { data: result, expiresAt: now + 10_000 })
    return result
  } catch (err) {
    console.warn('[checkPatientConsultationQuota] Failed to check quota:', err)
    return {
      allowed: true,
      maxAllowed: 1,
      usedCount: 0,
      remaining: 1,
      durationMonths: 1,
      isTrial: false,
      planName: 'Care Plan',
    }
  }
}

/**
 * Returns a high-speed complete summary of consultation quotas for Doctor, Dietitian, and Fitness Coach.
 */
export async function getPatientConsultationSummary(patientId: string) {
  const [doctorQuota, dietitianQuota, fitnessQuota] = await Promise.all([
    checkPatientConsultationQuota(patientId, 'doctor'),
    checkPatientConsultationQuota(patientId, 'dietitian'),
    checkPatientConsultationQuota(patientId, 'fitness_coach'),
  ])

  const durationMonths = doctorQuota.durationMonths || 1

  return {
    doctor: doctorQuota,
    dietitian: dietitianQuota,
    fitness_coach: fitnessQuota,
    durationMonths,
    totalAllowed: doctorQuota.maxAllowed + dietitianQuota.maxAllowed + fitnessQuota.maxAllowed,
    totalUsed: doctorQuota.usedCount + dietitianQuota.usedCount + fitnessQuota.usedCount,
    totalRemaining: doctorQuota.remaining + dietitianQuota.remaining + fitnessQuota.remaining,
    planName: doctorQuota.planName,
  }
}

export async function getActivePatientSubscription(patientId: string) {
  try {
    const { data: sub, error } = await supabaseAdmin
      .from('subscriptions')
      .select('*, treatment_cycles(*)')
      .eq('patient_id', patientId)
      .eq('status', 'ACTIVE')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!error && sub) {
      const bounds = resolveSubscriptionBounds(sub)
      if (!bounds.isActive) {
        return {
          ...sub,
          status: 'EXPIRED',
          starts_at: bounds.startsAt?.toISOString() || sub.starts_at || null,
          ends_at: bounds.endsAt?.toISOString() || sub.ends_at || null,
        }
      }
      return {
        ...sub,
        starts_at: bounds.startsAt?.toISOString() || sub.starts_at || null,
        ends_at: bounds.endsAt?.toISOString() || sub.ends_at || null,
      }
    }

    // Fallback: check if legacy payment exists
    const { data: legacyTxn } = await supabaseAdmin
      .from('payment_transactions')
      .select('*')
      .eq('patient_id', patientId)
      .in('payment_type', ['membership', 'combined'])
      .in('status', ['success', 'paid'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (legacyTxn) {
      const duration = Number(legacyTxn.metadata?.durationMonths || 1)
      const legacyPlanId = legacyTxn.metadata?.planId || legacyTxn.metadata?.plan_id || null
      const legacyProgramName =
        legacyTxn.membership_tier ||
        legacyTxn.plan_name_snapshot ||
        legacyTxn.metadata?.planName ||
        legacyTxn.metadata?.plan_name ||
        (legacyPlanId === '90000000-0000-4000-8000-000000000090' ? '90-Day Guided Wellness Pack' : `${duration} Month Treatment Program`)
      return {
        id: legacyTxn.id,
        patient_id: patientId,
        plan_id: legacyPlanId,
        duration_months: duration,
        program_name: legacyProgramName,
        base_monthly_price: Number(legacyTxn.amount || DEFAULT_BASE_MONTHLY_RATE),
        original_price: Number(legacyTxn.amount || DEFAULT_BASE_MONTHLY_RATE),
        discount_percentage: 0,
        discount_amount: 0,
        final_price: Number(legacyTxn.amount || DEFAULT_BASE_MONTHLY_RATE),
        start_date: legacyTxn.created_at.split('T')[0],
        end_date: new Date(new Date(legacyTxn.created_at).getTime() + duration * 30 * 86400000).toISOString().split('T')[0],
        status: 'ACTIVE',
        payment_status: 'PAID',
        payment_transaction_id: legacyTxn.transaction_id,
        treatment_cycles: [],
      }
    }

    return null
  } catch (err) {
    console.error('Error in getActivePatientSubscription:', err)
    return null
  }
}

/**
 * Idempotent subscription activation and dynamic treatment cycle provisioning.
 * Records complete commercial pricing snapshot at purchase time.
 */
export async function activateSubscriptionForPatient(params: {
  patientId: string
  durationMonths?: number
  planId?: string
  paymentTransactionId: string
  paidAmount: number
  taxAmount?: number
  metadata?: Record<string, unknown>
}) {
  // 1. Idempotency Check: Prevent duplicate subscriptions for the same payment transaction
  if (params.paymentTransactionId) {
    const { data: existingSub } = await supabaseAdmin
      .from('subscriptions')
      .select('*, treatment_cycles(*)')
      .eq('payment_transaction_id', params.paymentTransactionId)
      .maybeSingle()

    if (existingSub) {
      console.log(`[subscriptionService] Subscription already activated for transaction ${params.paymentTransactionId}. Returning existing record.`)
      return { subscription: existingSub, alreadyActivated: true }
    }
  }

  // 2. Authoritative pricing lookup (server-side from DB plan or duration)
  const lookupKey = params.planId || params.durationMonths || 1
  const pricing = await getAuthoritativeSubscriptionPricing(lookupKey)

  // 3. Prevent duplicate concurrent ACTIVE subscriptions for the same patient
  const { data: currentActiveSub } = await supabaseAdmin
    .from('subscriptions')
    .select('id, start_date, end_date, starts_at, ends_at, timezone, duration_months, program_name, status, created_at')
    .eq('patient_id', params.patientId)
    .eq('status', 'ACTIVE')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (currentActiveSub) {
    const timeSinceCreated = Date.now() - new Date(currentActiveSub.created_at).getTime()
    if (timeSinceCreated < 60 * 1000) {
      console.log(`[subscriptionService] Rapid duplicate subscription request detected for patient ${params.patientId}. Returning current active subscription.`)
      return { subscription: currentActiveSub, alreadyActivated: true }
    }
  }

  const userTimezone = String(params.metadata?.timezone || currentActiveSub?.timezone || DEFAULT_USER_TIMEZONE)
  const durationDays = Number(params.metadata?.duration_days || pricing.durationMonths * 30)

  let startDate = new Date()
  let endDate = computeLocalEndOfDayUtc(startDate, durationDays, userTimezone)

  if (currentActiveSub) {
    const bounds = resolveSubscriptionBounds(currentActiveSub)
    if (bounds.isActive && bounds.endsAt) {
      // Early renewal: stack +durationDays onto existing ends_at
      startDate = bounds.startsAt || new Date()
      endDate = computeLocalEndOfDayUtc(bounds.endsAt, durationDays, userTimezone)
      await supabaseAdmin
        .from('subscriptions')
        .update({ status: 'UPGRADED', updated_at: new Date().toISOString() })
        .eq('id', currentActiveSub.id)
    } else {
      // Post-expiry renewal: start fresh from NOW() and mark old row EXPIRED
      await supabaseAdmin
        .from('subscriptions')
        .update({ status: 'EXPIRED', updated_at: new Date().toISOString() })
        .eq('id', currentActiveSub.id)
    }
  }

  // 3. Create Subscription record with complete commercial terms snapshot
  const subscriptionId = randomUUID()
  const subscriptionPayload = {
    id: subscriptionId,
    tenant_id: '8liv',
    patient_id: params.patientId,
    duration_months: pricing.durationMonths,
    program_name: pricing.programName,
    base_monthly_price: pricing.baseMonthlyPrice,
    original_price: pricing.originalPrice,
    discount_percentage: pricing.discountPercentage,
    discount_amount: pricing.discountAmount,
    final_price: pricing.finalPrice,
    start_date: formatDateInTimeZone(startDate, userTimezone),
    end_date: formatDateInTimeZone(endDate, userTimezone),
    starts_at: startDate.toISOString(),
    ends_at: endDate.toISOString(),
    timezone: userTimezone,
    status: 'ACTIVE',
    payment_status: 'PAID',
    payment_transaction_id: params.paymentTransactionId,
    // Commercial Snapshot fields:
    plan_id: pricing.planId || null,
    plan_name_snapshot: pricing.programName,
    base_price_snapshot: pricing.originalPrice,
    discount_percentage_snapshot: pricing.discountPercentage,
    discount_amount_snapshot: pricing.discountAmount,
    tax_snapshot: params.taxAmount || 0,
    final_price_snapshot: pricing.finalPrice,
    currency: pricing.currency || 'INR',
    pricing_version: 1,
    metadata: params.metadata || {},
  }

  let { data: subscription, error: subError } = await supabaseAdmin
    .from('subscriptions')
    .insert(subscriptionPayload)
    .select('*')
    .single()

  if (subError && subscriptionPayload.plan_id) {
    console.warn('Retrying subscription insert with plan_id=null after error:', subError.message)
    const retry = await supabaseAdmin
      .from('subscriptions')
      .insert({ ...subscriptionPayload, plan_id: null })
      .select('*')
      .single()
    subscription = retry.data
    subError = retry.error
  }

  if (subError) {
    console.error('Failed to create subscription record in database:', subError.message)
  }

  // 4. Automatically provision exactly N treatment cycles dynamically based on duration_months
  const targetSubId = subscription?.id || subscriptionId
  const { count: existingCycleCount } = await supabaseAdmin
    .from('treatment_cycles')
    .select('id', { count: 'exact', head: true })
    .eq('subscription_id', targetSubId)

  if ((existingCycleCount || 0) === 0) {
    const cyclesToInsert = []
    const numberOfCycles = pricing.durationMonths

    for (let cycleNum = 1; cycleNum <= numberOfCycles; cycleNum++) {
      const cycleStart = new Date(startDate.getTime() + (cycleNum - 1) * 30 * 86400000)
      const cycleEnd = new Date(cycleStart.getTime() + 30 * 86400000)

      cyclesToInsert.push({
        tenant_id: '8liv',
        subscription_id: targetSubId,
        patient_id: params.patientId,
        cycle_number: cycleNum,
        start_date: cycleStart.toISOString().split('T')[0],
        end_date: cycleEnd.toISOString().split('T')[0],
        status: cycleNum === 1 ? 'ACTIVE' : 'PENDING',
        consultation_used: false,
        metadata: {
          provisioned_at: new Date().toISOString(),
          plan_name: pricing.programName,
        },
      })
    }

    try {
      const { error: cyclesError } = await supabaseAdmin
        .from('treatment_cycles')
        .insert(cyclesToInsert)

      if (cyclesError) {
        console.warn('Could not insert treatment cycles into treatment_cycles table:', cyclesError.message)
      }
    } catch (cycleErr) {
      console.warn('Treatment cycle provisioning warning:', cycleErr)
    }
  }

  // 5. Update patient journey state
  try {
    await supabaseAdmin
      .from('patient_journey_state')
      .upsert({
        patient_id: params.patientId,
        membership_status: 'ACTIVE',
        onboarding_completed: true,
        current_journey_step: 'DASHBOARD',
        dashboard_access: true,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'patient_id' })

    await supabaseAdmin
      .from('health_assessments')
      .update({
        onboarding_completed: true,
        membership_status: 'ACTIVE',
        current_journey_step: 'DASHBOARD',
      })
      .eq('patient_id', params.patientId)
  } catch (journeyErr) {
    console.warn('Journey state update notice:', journeyErr)
  }

  // 6. Emit domain notification event
  try {
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('email, first_name')
      .eq('id', params.patientId)
      .maybeSingle()

    if (profile?.email) {
      await emitNotificationEvent({
        eventType: 'SUBSCRIPTION_ACTIVATED',
        entityType: 'subscription',
        entityId: subscription?.id || subscriptionId,
        recipientUserId: params.patientId,
        recipientEmail: profile.email,
        subject: `Your ${pricing.programName} is Active`,
        messageContent: `Welcome to 8LIV. Your ${pricing.programName} has been activated for ${pricing.durationMonths} months. You can now access your treatment dashboard and monthly clinical cycles.`,
      })
    }
  } catch (notifErr) {
    console.warn('Subscription activation notification warning:', notifErr)
  }

  return subscription || {
    id: subscriptionId,
    patient_id: params.patientId,
    duration_months: pricing.durationMonths,
    program_name: pricing.programName,
    final_price: pricing.finalPrice,
    status: 'ACTIVE',
  }
}
