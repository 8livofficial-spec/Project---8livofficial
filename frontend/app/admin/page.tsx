'use client';
/* eslint-disable @next/next/no-html-link-for-pages */

import { Suspense, useState, useEffect, useRef, type ChangeEvent, type FormEvent } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useRouter, useSearchParams } from 'next/navigation';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area } from 'recharts';
import { ShieldCheck, Users, User, Video, Apple, Dumbbell, Clock, Stethoscope, Pill, Package, Syringe, Activity, CheckCircle2, Home as HomeIcon, PhoneOff, FileText, Scale, Target, ChevronRight, AlertCircle, Wallet, ArrowDownToLine, Upload, RefreshCw, LogOut, Link2, Timer, Trash2, GitMerge, ClipboardList, DollarSign, Calendar, UserCheck, XCircle, TrendingUp, BadgeCheck, Menu, X, Copy, KeyRound, Sparkles, Check, Building2, UserPlus } from 'lucide-react';
import { motion } from 'framer-motion';
import SessionMonitor from '@/components/admin/SessionMonitor';
import { authedFetch } from '@/lib/apiClient';

type AdminTab =
  | 'dashboard'
  | 'patients'
  | 'providers'
  | 'doctors'
  | 'staff'
  | 'dietitians'
  | 'nutritionists'
  | 'appointments'
  | 'video-consultations'
  | 'coaching-sessions'
  | 'memberships'
  | 'analytics'
  | 'payments'
  | 'provider-wallets'
  | 'prescription-fulfilment'
  | 'reports'
  | 'notifications'
  | 'audit-logs'
  | 'platform-settings'
  | 'admin-profile';

type AdminView = 'dashboard' | 'patients' | 'providers' | 'doctors' | 'connections' | 'payments' | 'provider-wallets' | 'membership-plans' | 'staff' | 'placeholder';
// ── Helper: format duration from timestamps ──────────────────────────────
function fmtDuration(startedAt: string | null, endedAt: string | null): string {
  if (!startedAt) return '—';
  const start = new Date(startedAt).getTime();
  const end = endedAt ? new Date(endedAt).getTime() : Date.now();
  const diffMs = end - start;
  if (diffMs < 0) return '—';
  const h = Math.floor(diffMs / 3600000);
  const m = Math.floor((diffMs % 3600000) / 60000);
  const s = Math.floor((diffMs % 60000) / 1000);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder';
const supabase = createClient(supabaseUrl, supabaseKey);

function AdminDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  const [labReportUploading, setLabReportUploading] = useState(false);
  const [labReportUploadingPatientId, setLabReportUploadingPatientId] = useState<string | null>(null);
  const [patientLogs, setPatientLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCall, setActiveCall] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [prescribeLoading, setPrescribeLoading] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminTab>('dashboard');
  const [selectedDoctor, setSelectedDoctor] = useState<any>(null);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [providerPayouts, setProviderPayouts] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [walletSubTab, setWalletSubTab] = useState<'overview' | 'payouts' | 'audit'>('overview');
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustingProvider, setAdjustingProvider] = useState<any>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [paymentTransactions, setPaymentTransactions] = useState<any[]>([]);
  const [payoutLoading, setPayoutLoading] = useState(false);
  const [connections, setConnections] = useState<any[]>([]);
  const [selectedConnection, setSelectedConnection] = useState<any>(null);

  // ── Auth states ────────────────────────────────────────────────────────
  const [adminUser, setAdminUser] = useState<any>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleAdminSessionExpired = () => {
    setAuthError('Session expired. Please login again.');
    router.push('/login');
  };

  const adminFetch = async (url: string, options?: RequestInit) => {
    try {
      const response = await authedFetch(url, options);
      if (response.status === 401) {
        handleAdminSessionExpired();
      }
      return response;
    } catch (error) {
      if (error instanceof Error && error.message.toLowerCase().includes('sign in')) {
        handleAdminSessionExpired();
      }
      throw error;
    }
  };

  // ── New Tab state ──────────────────────────────────────────────────────
  const [allStaff, setAllStaff] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [selectedStaff, setSelectedStaff] = useState<any>(null);
  const [providers, setProviders] = useState<any[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<any>(null);
  const [providersWarning, setProvidersWarning] = useState('');

  // ── Care Team Assignment state ──────────────────────────────────────────
  const [currentAssignment, setCurrentAssignment] = useState<any>(null);
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [updatingAssignment, setUpdatingAssignment] = useState(false);

  // ── Pagination and KPI States ──────────────────────────────────────────
  const [patientsPage, setPatientsPage] = useState(1);
  const [patientsTotalPages, setPatientsTotalPages] = useState(1);
  const [patientsLimit] = useState(25);
  const [patientsCount, setPatientsCount] = useState(0);
  const [eligibleCount, setEligibleCount] = useState(0);
  const [paidCount, setPaidCount] = useState(0);
  const [appointmentCount, setAppointmentCount] = useState(0);
  const [progressCount, setProgressCount] = useState(0);

  const [providersPage, setProvidersPage] = useState(1);
  const [providersLimit] = useState(25);

  const [connectionsPage, setConnectionsPage] = useState(1);
  const [connectionsTotalPages, setConnectionsTotalPages] = useState(1);
  const [connectionsLimit] = useState(25);

  const [paymentsPage, setPaymentsPage] = useState(1);
  const [paymentsTotalPages, setPaymentsTotalPages] = useState(1);
  const [paymentsLimit] = useState(25);

  const [payoutsPage, setPayoutsPage] = useState(1);
  const [payoutsTotalPages, setPayoutsTotalPages] = useState(1);
  const [payoutsLimit] = useState(25);

  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditLimit] = useState(25);

  const [paginatedPayouts, setPaginatedPayouts] = useState<any[]>([]);
  const [successfulPaymentsCount, setSuccessfulPaymentsCount] = useState(0);
  const [pendingPaymentsCount, setPendingPaymentsCount] = useState(0);
  const [failedPaymentsCount, setFailedPaymentsCount] = useState(0);
  const [refundsCount, setRefundsCount] = useState(0);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [todayRevenue, setTodayRevenue] = useState(0);
  const [consultationRevenue, setConsultationRevenue] = useState(0);
  const [membershipRevenue, setMembershipRevenue] = useState(0);
  const [totalProviderEarnings, setTotalProviderEarnings] = useState(0);

  // Helper search change that resets pages
  const handleSearchChange = (val: string) => {
    setManagementSearch(val);
    setPatientsPage(1);
    setProvidersPage(1);
    setConnectionsPage(1);
    setPaymentsPage(1);
    setPayoutsPage(1);
    setAuditPage(1);
  };

  // ── Revenue State ───────────────────────────────────────────────────────
  const [monthlyRevenue, setMonthlyRevenue] = useState<number>(0);
  const [dashboardSummary, setDashboardSummary] = useState<any>({
    totalPatients: 0,
    activePatients: 0,
    totalDoctors: 0,
    doctorsOnline: 0,
    todaysConsultations: 0,
    activeVideoCalls: 0,
    completedConsultations: 0,
    pendingConsultations: 0,
    missedConsultations: 0,
    cancelledConsultations: 0,
    patientsWaiting: 0,
    monthlyRevenue: 0,
    platformEarnings: 0,
    pendingPayouts: 0,
    goldMembers: 0,
    silverMembers: 0
  });
  const [dashboardRecentActivities, setDashboardRecentActivities] = useState<any[]>([]);
  const [dashboardCharts, setDashboardCharts] = useState<{
    revenueOverview?: Array<{ day: string; dateKey?: string; revenue: number }>;
    dailyConsultations?: Array<{ day: string; dateKey?: string; consultations: number }>;
    membershipDistribution?: Array<{ name: string; value: number; color: string }>;
    consultationStatus?: Array<{ name: string; value: number; color: string }>;
    doctorWorkload?: Array<{ name: string; consultations: number }>;
    patientGrowth?: Array<{ day: string; patients: number }>;
    revenueVsPayout?: Array<{ day: string; revenue: number; payouts: number }>;
  } | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const fetchDashboardData = async () => {
    if (!adminUser?.id) return;
    setDashboardLoading(true);
    try {
      const res = await adminFetch('/api/admin/dashboard');
      if (res.ok) {
        const data = await res.json();
        setDashboardSummary(data.summary || {});
        setDashboardRecentActivities(data.recentActivities || []);
        setDashboardCharts(data.charts || null);
      }
    } catch (err) {
      console.error('[Dashboard Fetch Error]', err);
    } finally {
      setDashboardLoading(false);
    }
  };

  // ── Staff Form state ────────────────────────────────────────────────────
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<'admin' | 'doctor' | 'dietitian' | 'trainer' | 'support_agent' | 'care_coordinator'>('doctor');
  const [staffFirstName, setStaffFirstName] = useState('');
  const [staffLastName, setStaffLastName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffAccountNumber, setStaffAccountNumber] = useState('');
  const [staffIfsc, setStaffIfsc] = useState('');
  const [staffBankName, setStaffBankName] = useState('');
  const [staffBeneficiaryName, setStaffBeneficiaryName] = useState('');
  const [staffUpiId, setStaffUpiId] = useState('');
  const [staffSubmitting, setStaffSubmitting] = useState(false);
  const [staffDeleting, setStaffDeleting] = useState(false);
  const [providerSubmitting, setProviderSubmitting] = useState(false);

  // ── Credentials Success Modal state ─────────────────────────────────────
  const [createdCredentialsModal, setCreatedCredentialsModal] = useState<{
    isOpen: boolean;
    name: string;
    email: string;
    password: string;
    role: string;
  }>({
    isOpen: false,
    name: '',
    email: '',
    password: '',
    role: '',
  });
  const [copiedField, setCopiedField] = useState<'all' | 'email' | 'password' | null>(null);

  // ── Helper to generate secure random password ───────────────────────────
  const generateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
    let pwd = '8Liv@';
    for (let i = 0; i < 7; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return pwd;
  };

  // ── Plan Form state ─────────────────────────────────────────────────────
  const [planId, setPlanId] = useState('');
  const [planName, setPlanName] = useState('');
  const [planDurationMonths, setPlanDurationMonths] = useState('1');
  const [planDoctorConsultations, setPlanDoctorConsultations] = useState('1');
  const [planDietitianConsultations, setPlanDietitianConsultations] = useState('1');
  const [planFitnessCoachConsultations, setPlanFitnessCoachConsultations] = useState('1');
  const [planPrice, setPlanPrice] = useState('');
  const [planFirstTimePrice, setPlanFirstTimePrice] = useState('');
  const [planConsultFee, setPlanConsultFee] = useState('350');
  const [planFeatures, setPlanFeatures] = useState('');
  const [planDescription, setPlanDescription] = useState('');
  const [planDisplayOrder, setPlanDisplayOrder] = useState('1');
  const [planValidFrom, setPlanValidFrom] = useState('');
  const [planValidUntil, setPlanValidUntil] = useState('');
  const [planIsActive, setPlanIsActive] = useState(true);
  const [planDiscountCode, setPlanDiscountCode] = useState('');
  const [planDiscountPercent, setPlanDiscountPercent] = useState('0');
  const [planSubmitting, setPlanSubmitting] = useState(false);
  const [managementSearch, setManagementSearch] = useState('');
  const [eligibilityFilter, setEligibilityFilter] = useState('all');
  const [membershipFilter, setMembershipFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [appointmentFilter, setAppointmentFilter] = useState('all');
  const [labFilter, setLabFilter] = useState('all');
  const [paymentTab, setPaymentTab] = useState('all');
  const [providerFilter, setProviderFilter] = useState('all');
  const [providerFullName, setProviderFullName] = useState('');
  const [providerEmail, setProviderEmail] = useState('');
  const [providerPassword, setProviderPassword] = useState('');
  const [providerPhone, setProviderPhone] = useState('');
  const [providerRole, setProviderRole] = useState<'doctor' | 'dietitian' | 'nutritionist' | 'fitness_coach'>('doctor');
  const [providerSpecialization, setProviderSpecialization] = useState('Endocrinologist');
  const [providerQualification, setProviderQualification] = useState('');
  const [providerExperience, setProviderExperience] = useState('');
  const [providerLicense, setProviderLicense] = useState('');
  const [providerPhoto, setProviderPhoto] = useState('');
  const [providerConsultationType, setProviderConsultationType] = useState('Video Consultation');
  const [providerPayoutAmount, setProviderPayoutAmount] = useState('300');
  const [providerStatus, setProviderStatus] = useState<'active' | 'inactive'>('active');
  const [providerAccountNumber, setProviderAccountNumber] = useState('');
  const [providerIfsc, setProviderIfsc] = useState('');
  const [providerBankName, setProviderBankName] = useState('');
  const [providerBeneficiaryName, setProviderBeneficiaryName] = useState('');
  const [providerUpi, setProviderUpi] = useState('');

  // ── Commercial Rules state ──────────────────────────────────────────────
  const [commercialRules, setCommercialRules] = useState({
    consultationFee: 350,
    doctorPayout: 300,
    dietitianPayout: 250,
    fitnessCoachPayout: 250,
    platformCommission: 50,
  });
  const [commercialModalOpen, setCommercialModalOpen] = useState(false);
  const [commercialLoading, setCommercialLoading] = useState(false);
  const [commercialSubmitting, setCommercialSubmitting] = useState(false);
  const [commercialEditForm, setCommercialEditForm] = useState({
    consultationFee: '350',
    doctorPayout: '300',
    dietitianPayout: '250',
    fitnessCoachPayout: '250',
  });
  const [commercialMsg, setCommercialMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const tab = searchParams.get('tab') as AdminTab | null;
    const validTabs: AdminTab[] = [
      'dashboard', 'patients', 'providers', 'doctors', 'staff', 'dietitians', 'nutritionists', 'appointments',
      'video-consultations', 'memberships', 'analytics', 'payments', 'provider-wallets',
      'reports', 'notifications', 'audit-logs', 'platform-settings', 'admin-profile',
    ];
    if (tab && validTabs.includes(tab)) {
      setAdminTab(tab);
    }
  }, [searchParams]);

  const resetStaffForm = () => {
    setStaffEmail('');
    setStaffPassword(generateRandomPassword());
    setStaffRole('doctor');
    setStaffFirstName('');
    setStaffLastName('');
    setStaffPhone('');
    setStaffAccountNumber('');
    setStaffIfsc('');
    setStaffBankName('');
    setStaffBeneficiaryName('');
    setStaffUpiId('');
  };

  const providerSpecializationOptions: Record<string, string[]> = {
    doctor: ['Endocrinologist', 'General Physician', 'Diabetologist'],
    dietitian: ['Clinical Dietitian', 'Weight Loss Dietitian', 'Diabetes Dietitian'],
    nutritionist: ['Weight Management Nutritionist', 'Sports Nutritionist', 'Lifestyle Nutritionist'],
    fitness_coach: ['Home Workout', 'Gym Workout', 'Weight Loss Fitness Coach'],
  };

  const resetProviderForm = () => {
    setProviderFullName('');
    setProviderEmail('');
    setProviderPassword(generateRandomPassword());
    setProviderPhone('');
    setProviderRole('doctor');
    setProviderSpecialization('Endocrinologist');
    setProviderQualification('');
    setProviderExperience('');
    setProviderLicense('');
    setProviderPhoto('');
    setProviderConsultationType('Video Consultation');
    setProviderPayoutAmount('300');
    setProviderStatus('active');
    setProviderAccountNumber('');
    setProviderIfsc('');
    setProviderBankName('');
    setProviderBeneficiaryName('');
    setProviderUpi('');
    setSelectedProvider(null);
  };

  const fetchProviders = async () => {
    if (!adminUser?.id) return;
    try {
      const res = await adminFetch('/api/admin/providers');
      if (res.status === 401) {
        setAuthError('Session expired. Please login again.');
        router.push('/login');
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setProviders(data.providers || []);
      setProvidersWarning(data.warning || '');
    } catch (err) {
      if (err instanceof Error && err.message.includes('sign in')) {
        setAuthError('Session expired. Please login again.');
        router.push('/login');
        return;
      }
      console.error('[Providers Fetch Error]', err);
    }
  };

  const handleCreateProvider = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminUser?.id) return;
    if (!providerFullName || !providerEmail || (!selectedProvider && !providerPassword) || !providerRole) {
      alert(selectedProvider ? 'Full name, email, and role are required.' : 'Full name, email, password, and role are required.');
      return;
    }

    setProviderSubmitting(true);
    try {
      const bankDetailsObj = {
        account_number: providerAccountNumber || '',
        ifsc: providerIfsc ? providerIfsc.toUpperCase() : '',
        bank_name: providerBankName || '',
        beneficiary_name: providerBeneficiaryName || providerFullName,
      };

      const payload = selectedProvider
        ? {
          providerId: selectedProvider.provider_id,
          updates: {
            full_name: providerFullName,
            email: providerEmail,
            phone_number: providerPhone,
            role: providerRole,
            specialization: providerSpecialization,
            qualification: providerQualification,
            years_experience: Number(providerExperience || 0),
            registration_number: providerLicense,
            profile_photo_url: providerPhoto,
            consultation_type: providerConsultationType,
            payout_amount: Number(providerPayoutAmount || 0),
            status: providerStatus,
            bank_account_details: bankDetailsObj,
            upi_id: providerUpi,
          },
        }
        : {
          fullName: providerFullName,
          email: providerEmail,
          password: providerPassword,
          phoneNumber: providerPhone,
          role: providerRole,
          specialization: providerSpecialization,
          qualification: providerQualification,
          yearsExperience: providerExperience,
          registrationNumber: providerLicense,
          profilePhotoUrl: providerPhoto,
          consultationType: providerConsultationType,
          payoutAmount: providerPayoutAmount,
          status: providerStatus,
          bankAccountDetails: bankDetailsObj,
          accountNumber: providerAccountNumber,
          ifsc: providerIfsc,
          bankName: providerBankName,
          beneficiaryName: providerBeneficiaryName,
          upiId: providerUpi,
        };
      const res = await adminFetch('/api/admin/providers', {
        method: selectedProvider ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.status === 401) {
        setAuthError('Session expired. Please login again.');
        router.push('/login');
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Failed to save provider.');

      if (!selectedProvider) {
        setCreatedCredentialsModal({
          isOpen: true,
          name: providerFullName,
          email: providerEmail,
          password: providerPassword,
          role: providerRole,
        });
      } else {
        alert('Provider updated successfully.');
      }

      resetProviderForm();
      await Promise.all([fetchProviders(), fetchStaffProfiles(), fetchPayoutsData()]);
    } catch (err: any) {
      alert(err.message || 'Failed to create provider.');
    } finally {
      setProviderSubmitting(false);
    }
  };

  const handleProviderStatus = async (provider: any, status: 'active' | 'inactive') => {
    if (!adminUser?.id) return;
    try {
      const res = await adminFetch('/api/admin/providers', {
        method: 'PATCH',
        body: JSON.stringify({ providerId: provider.provider_id, updates: { status } }),
      });
      const data = await res.json();
      if (res.status === 401) {
        setAuthError('Session expired. Please login again.');
        router.push('/login');
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Failed to update provider.');
      await fetchProviders();
    } catch (err: any) {
      alert(err.message || 'Failed to update provider.');
    }
  };

  const openAdminTab = (tab: AdminTab) => {
    if (tab === 'prescription-fulfilment') {
      router.push('/admin/prescriptions');
      return;
    }
    if (tab === 'coaching-sessions') {
      router.push('/admin/coaching-sessions');
      return;
    }
    setAdminTab(tab);
    router.push(`/admin?tab=${tab}`);
  };

  const editProvider = (provider: any) => {
    setSelectedProvider(provider);
    setProviderFullName(provider.full_name || provider.name || '');
    setProviderEmail(provider.email || '');
    setProviderPassword('');
    setProviderPhone(provider.phone_number || '');
    const role = (provider.role || 'doctor') as typeof providerRole;
    setProviderRole(role);
    setProviderSpecialization(provider.specialization || providerSpecializationOptions[role]?.[0] || '');
    setProviderQualification(provider.qualification || '');
    setProviderExperience(String(provider.years_experience || ''));
    setProviderLicense(provider.registration_number || '');
    setProviderPhoto(provider.profile_photo_url || '');
    setProviderConsultationType(provider.consultation_type || 'Video Consultation');
    setProviderPayoutAmount(String(provider.payout_amount || 0));
    setProviderStatus(provider.status || 'active');
    const bankObj = provider.bank_account_details || {};
    setProviderAccountNumber(bankObj.account_number || bankObj.accountNumber || '');
    setProviderIfsc(bankObj.ifsc || bankObj.ifscCode || '');
    setProviderBankName(bankObj.bank_name || bankObj.bankName || '');
    setProviderBeneficiaryName(bankObj.beneficiary_name || bankObj.accountHolderName || provider.full_name || '');
    setProviderUpi(provider.upi_id || '');
  };

  const viewPaymentReceipt = (payment: any) => {
    const paymentId = payment.id || payment.transaction_id
    if (!paymentId) {
      alert('Payment ID not available for this record.')
      return
    }
    window.open(`/api/payments/${paymentId}/receipt`, '_blank')
  };

  const downloadPaymentReceipt = async (payment: any) => {
    const paymentId = payment.id || payment.transaction_id
    if (!paymentId) {
      alert('Payment ID not available for this record.')
      return
    }
    try {
      const res = await adminFetch(`/api/payments/${paymentId}/receipt`)
      if (!res.ok) {
        throw new Error('Failed to generate official PDF receipt.')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `8LIV-Tax-Invoice-Receipt-${paymentId}.pdf`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Error downloading official receipt PDF:', err)
      window.open(`/api/payments/${paymentId}/receipt`, '_blank')
    }
  };

  const refundPayment = async (payment: any) => {
    if (!adminUser?.id) return;
    const confirmed = window.confirm(`Request refund for Rs ${Number(payment.amount || 0).toLocaleString('en-IN')}?`);
    if (!confirmed) return;
    try {
      const res = await adminFetch('/api/admin/payments/refund', {
        method: 'POST',
        body: JSON.stringify({ paymentId: payment.id, reason: 'Admin requested refund' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to request refund.');
      alert('Refund request recorded.');
      await fetchPayoutsData(true);
    } catch (err: any) {
      alert(err.message || 'Failed to request refund.');
    }
  };

  const openPatientFromPayment = (patientId: string) => {
    const patient = assessments.find(item => item.patient_id === patientId || item.id === patientId);
    if (patient) {
      setSelectedPatient(patient);
      openAdminTab('patients');
    } else {
      alert('Patient record not found for this payment.');
    }
  };

  const updatePayoutStatus = async (transactionId: string, payoutStatus: string) => {
    if (!adminUser?.id || !transactionId) return;
    try {
      const res = await adminFetch('/api/admin/provider-payouts', {
        method: 'PATCH',
        body: JSON.stringify({ transactionId, payoutStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update payout.');
      await fetchPayoutsData(true);
    } catch (err: any) {
      alert(err.message || 'Failed to update payout.');
    }
  };

  const resetPlanForm = () => {
    setPlanId('');
    setPlanName('');
    setPlanDurationMonths('1');
    setPlanDoctorConsultations('1');
    setPlanDietitianConsultations('1');
    setPlanFitnessCoachConsultations('1');
    setPlanPrice('');
    setPlanFirstTimePrice('');
    setPlanConsultFee('350');
    setPlanFeatures('');
    setPlanDescription('');
    setPlanDisplayOrder('1');
    setPlanValidFrom('');
    setPlanValidUntil('');
    setPlanIsActive(true);
    setPlanDiscountCode('');
    setPlanDiscountPercent('0');
    setSelectedPlan(null);
  };

  const handleEditPlan = (p: any) => {
    setSelectedPlan(p);
    setPlanId(p.id || '');
    setPlanName(p.name || '');
    const dur = p.duration_months || 1;
    setPlanDurationMonths(String(dur));
    const meta = (p.metadata || {}) as Record<string, any>;
    const maxC = meta.max_consultations || {};
    setPlanDoctorConsultations(String(maxC.doctor ?? (dur === 1 ? 1 : dur)));
    setPlanDietitianConsultations(String(maxC.dietitian ?? (dur === 1 ? 1 : dur)));
    setPlanFitnessCoachConsultations(String(maxC.fitness_coach ?? (dur === 1 ? 1 : dur)));
    const baseP = p.base_price ?? p.price_monthly ?? '';
    const firstP = p.final_price ?? meta.first_time_price ?? baseP;
    setPlanPrice(String(baseP));
    setPlanFirstTimePrice(String(firstP));
    setPlanConsultFee(String(p.consultation_fee ?? 350));
    setPlanFeatures(Array.isArray(p.features) ? p.features.join(', ') : (p.features || ''));
    setPlanDescription(p.description || '');
    setPlanDisplayOrder(String(p.display_order ?? 1));
    setPlanValidFrom(p.valid_from ? p.valid_from.split('T')[0] : '');
    setPlanValidUntil(p.valid_until ? p.valid_until.split('T')[0] : '');
    setPlanIsActive(p.status ? p.status === 'ACTIVE' : (p.is_active ?? true));
    setPlanDiscountPercent(String(p.discount_percentage ?? p.discount_percent ?? 0));
  };

  const handleTogglePlanStatus = async (plan: any) => {
    const currentActive = plan.status ? plan.status === 'ACTIVE' : (plan.is_active ?? true);
    const newStatus = currentActive ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await adminFetch('/api/admin/plans', {
        method: 'PATCH',
        body: JSON.stringify({ id: plan.id, status: newStatus })
      });
      if (!res.ok) {
        const errData = await res.json();
        alert(errData.error || 'Failed to toggle plan status');
        return;
      }
      await fetchPlans();
    } catch (err: any) {
      alert(err.message || 'Error toggling plan status');
    }
  };

  const savePlan = async (plan: any, updates: Record<string, any>) => {
    if (!adminUser?.id) return;
    const name = updates.name || plan.name;
    const priceMonthly = updates.priceMonthly ?? plan.price_monthly ?? updates.basePrice ?? plan.base_price ?? 0;
    const features = updates.features ?? plan.features ?? [];
    const durationMonths = updates.durationMonths ?? plan.duration_months ?? 1;
    const res = await adminFetch('/api/admin/plans', {
      method: 'POST',
      body: JSON.stringify({
        id: plan.id,
        name,
        durationMonths,
        basePrice: priceMonthly,
        features,
        status: (updates.isActive ?? plan.is_active ?? true) ? 'ACTIVE' : 'INACTIVE',
        discountPercentage: updates.discountPercent ?? plan.discount_percentage ?? 0,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update plan.');
    await fetchPlans();
  };

  const handleRemoveStaff = async (staffMember: any) => {
    if (!adminUser) return;
    if (staffMember.id === adminUser.id) {
      alert("Security Block: You cannot delete your own logged-in admin account!");
      return;
    }

    const firstConfirm = window.confirm(
      `Are you absolutely sure you want to remove ${staffMember.first_name} ${staffMember.last_name} (${staffMember.role})?\n\nThis will completely delete their account and dissociate them from all assigned care teams.`
    );
    if (!firstConfirm) return;

    const doubleCheck = window.prompt(
      `CRITICAL WARNING: This action cannot be undone.\nTo permanently delete this user, please type the word 'REMOVE' below:`
    );
    if (doubleCheck !== 'REMOVE') {
      alert("Action cancelled. Input did not match 'REMOVE'.");
      return;
    }

    setStaffDeleting(true);
    try {
      const res = await adminFetch(`/api/admin/users?userId=${staffMember.id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete staff member.');
      }
      alert(`Successfully removed ${staffMember.first_name} ${staffMember.last_name} from the system.`);
      setSelectedStaff(null);
      
      // Refresh all necessary listings in background
      await Promise.all([
        fetchStaffProfiles(),
        fetchPayoutsData(),
        fetchConnections(),
        fetchPatients()
      ]);
    } catch (err: any) {
      console.error('[Remove Staff Error]', err);
      alert('Error removing staff member: ' + err.message);
    } finally {
      setStaffDeleting(false);
    }
  };

  useEffect(() => {
    async function checkAuthAndLoad() {
      try {
        setAuthChecking(true);
        const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr || !session?.user) {
          setAuthError('Please sign in to access the administrator control center.');
          setAuthChecking(false);
          setLoading(false);
          router.push('/');
          return;
        }


        const profileRes = await adminFetch('/api/admin/profile');
        if (!profileRes.ok) {
          setAuthError('Access Denied. You do not have permission to view the admin control center.');
          setAuthChecking(false);
          setLoading(false);
          return;
        }

        const { profile } = await profileRes.json();

        if (!profile || profile.role !== 'admin') {
          setAuthError('Access Denied. You do not have permission to view the admin control center.');
          setAuthChecking(false);
          setLoading(false);
          return;
        }

        setAdminUser(profile);
        setAuthChecking(false);
      } catch (err: any) {
        setAuthError('Authentication verification failed: ' + (err.message || err));
        setAuthChecking(false);
      } finally {
        setLoading(false);
      }
    }
    checkAuthAndLoad();
  }, []);

  // ── Tab specific effects with pagination dependencies ──────────────────
  useEffect(() => {
    if (!adminUser || (adminTab !== 'dashboard' && adminTab !== 'analytics')) return;
    fetchDashboardData();
  }, [adminTab, adminUser]);

  useEffect(() => {
    if (!adminUser || adminTab !== 'patients') return;
    fetchPatients();
  }, [adminTab, adminUser, patientsPage, managementSearch, eligibilityFilter, membershipFilter, paymentFilter, appointmentFilter]);

  useEffect(() => {
    if (!adminUser || adminTab !== 'providers') return;
    fetchProviders();
  }, [adminTab, adminUser, managementSearch]);

  useEffect(() => {
    if (!adminUser || (adminTab !== 'appointments' && adminTab !== 'video-consultations')) return;
    fetchConnections();
  }, [adminTab, adminUser, connectionsPage, managementSearch, appointmentFilter]);

  useEffect(() => {
    if (!adminUser || (adminTab !== 'provider-wallets' && adminTab !== 'payments')) return;
    fetchPayoutsData();
  }, [adminTab, adminUser, paymentsPage, payoutsPage, auditPage, managementSearch, paymentTab]);

  useEffect(() => {
    if (!adminUser || adminTab !== 'memberships') return;
    fetchPlans();
  }, [adminTab, adminUser]);

  useEffect(() => {
    if (!adminUser || (adminTab !== 'staff' && adminTab !== 'dietitians' && adminTab !== 'nutritionists')) return;
    fetchStaffProfiles();
  }, [adminTab, adminUser]);

  useEffect(() => {
    if (!adminUser || adminTab !== 'platform-settings') return;
    fetchCommercialRules();
  }, [adminTab, adminUser]);

  // ── Commercial Rules Fetch & Save ──────────────────────────────────────
  const fetchCommercialRules = async () => {
    try {
      setCommercialLoading(true);
      const res = await adminFetch('/api/admin/commercial-rules');
      if (res.ok) {
        const data = await res.json();
        if (data.rules) {
          setCommercialRules(data.rules);
          setCommercialEditForm({
            consultationFee: String(data.rules.consultationFee ?? 350),
            doctorPayout: String(data.rules.doctorPayout ?? 300),
            dietitianPayout: String(data.rules.dietitianPayout ?? 250),
            fitnessCoachPayout: String(data.rules.fitnessCoachPayout ?? 250),
          });
        }
      }
    } catch (err) {
      console.error('[Commercial Rules Fetch Error]', err);
    } finally {
      setCommercialLoading(false);
    }
  };

  const handleSaveCommercialRules = async (e: FormEvent) => {
    e.preventDefault();
    setCommercialSubmitting(true);
    setCommercialMsg(null);
    try {
      const consultFee = Number(commercialEditForm.consultationFee);
      const docPayout = Number(commercialEditForm.doctorPayout);
      const dietPayout = Number(commercialEditForm.dietitianPayout);
      const fitPayout = Number(commercialEditForm.fitnessCoachPayout);

      if (isNaN(consultFee) || consultFee <= 0) {
        setCommercialMsg({ type: 'error', text: 'Consultation fee must be a positive number.' });
        setCommercialSubmitting(false);
        return;
      }
      if (isNaN(docPayout) || docPayout < 0) {
        setCommercialMsg({ type: 'error', text: 'Doctor payout must be a non-negative number.' });
        setCommercialSubmitting(false);
        return;
      }

      const res = await adminFetch('/api/admin/commercial-rules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consultationFee: consultFee,
          doctorPayout: docPayout,
          dietitianPayout: isNaN(dietPayout) ? 250 : dietPayout,
          fitnessCoachPayout: isNaN(fitPayout) ? 250 : fitPayout,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update commercial rules');
      }

      if (data.rules) {
        setCommercialRules(data.rules);
      }
      setCommercialMsg({ type: 'success', text: 'Commercial rules saved! Consultation fee is now Rs ' + consultFee + '.' });
      setTimeout(() => {
        setCommercialModalOpen(false);
        setCommercialMsg(null);
      }, 1500);
    } catch (err: any) {
      setCommercialMsg({ type: 'error', text: err?.message || 'Failed to update commercial rules.' });
    } finally {
      setCommercialSubmitting(false);
    }
  };

  // ── Fetch staff profiles ───────────────────────────────────────────────
  const fetchStaffProfiles = async () => {
    try {
      const res = await adminFetch('/api/admin/users');
      if (!res.ok) throw new Error('Failed to load staff profiles.');
      const data = await res.json();
      setAllStaff(data.users || []);
    } catch (err) {
      console.error('[Staff Fetch Error]', err);
    }
  };

  // ── Fetch plans from backend API ───────────────────────────────────────
  const fetchPlans = async () => {
    try {
      const res = await adminFetch('/api/admin/plans');
      if (res.ok) {
        const data = await res.json();
        setPlans(data.plans || []);
      }
    } catch (err) {
      console.error('[Plans Fetch Error]', err);
    }
  };

  // ── Fetch assignments for a patient ────────────────────────────────────
  const fetchPatientAssignment = async (patientId: string) => {
    if (!adminUser) return;
    setAssignmentLoading(true);
    try {
      const res = await adminFetch(`/api/admin/assignments?patientId=${patientId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.assignment) {
          setCurrentAssignment({
            doctor_id: data.assignment.doctor_id || '',
            dietitian_id: data.assignment.dietitian_id || '',
            trainer_id: data.assignment.trainer_id || ''
          });
        } else {
          setCurrentAssignment({ doctor_id: '', dietitian_id: '', trainer_id: '' });
        }
      }
    } catch (err) {
      console.error('Failed to fetch patient assignments:', err);
    } finally {
      setAssignmentLoading(false);
    }
  };

  // ── Update Care Team clinician assignment ───────────────────────────────
  const handleUpdateAssignment = async (roleType: 'doctor' | 'dietitian' | 'trainer', value: string) => {
    if (!adminUser || !selectedPatient) return;
    setUpdatingAssignment(true);
    try {
      const payload = {
        patientId: selectedPatient.patient_id,
        doctorId: roleType === 'doctor' ? value : currentAssignment?.doctor_id,
        dietitianId: roleType === 'dietitian' ? value : currentAssignment?.dietitian_id,
        trainerId: roleType === 'trainer' ? value : currentAssignment?.trainer_id,
      };

      const res = await adminFetch('/api/admin/assignments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setCurrentAssignment({
          doctor_id: payload.doctorId || '',
          dietitian_id: payload.dietitianId || '',
          trainer_id: payload.trainerId || ''
        });
        alert('Care team updated and patient notified! ✅');
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update care team.');
      }
    } catch (err: any) {
      alert('Error updating assignment: ' + err.message);
    } finally {
      setUpdatingAssignment(false);
    }
  };

  // ── Fetch doctor-patient connections ───────────────────────────────────
  const fetchConnections = async () => {
    try {
      const params = new URLSearchParams({
        page: String(connectionsPage),
        limit: String(connectionsLimit),
        search: managementSearch,
        appointment: appointmentFilter,
      });
      const res = await adminFetch(`/api/admin/connections?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load connections.');
      const data = await res.json();
      setConnections(data.connections || []);
      setConnectionsTotalPages(data.totalPages || 0);
    } catch (err) {
      console.error('[Connections Fetch Error]', err);
    }
  };

  const fetchPatients = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(patientsPage),
        limit: String(patientsLimit),
        search: managementSearch,
        eligibility: eligibilityFilter,
        membership: membershipFilter,
        payment: paymentFilter,
        appointment: appointmentFilter,
        lab: labFilter,
      });
      const res = await adminFetch(`/api/admin/patients?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load patients.');
      const data = await res.json();
      setAssessments(data.patients || []);
      setPatientsTotalPages(data.totalPages || 0);
      setPatientsCount(data.summary?.total || 0);
      setEligibleCount(data.summary?.eligible || 0);
      setPaidCount(data.summary?.paid || 0);
      setAppointmentCount(data.summary?.appointments || 0);
      setProgressCount(data.summary?.progress || 0);

    } catch (err) {
      console.error('[Patients Fetch Error]', err);
    }
    setLoading(false);
  };

  const fetchPayoutsData = async (force: boolean | any = false) => {
    const isForce = force === true;
    setPayoutLoading(true);
    try {
      const params = new URLSearchParams({
        paymentsPage: String(paymentsPage),
        paymentsLimit: String(paymentsLimit),
        payoutsPage: String(payoutsPage),
        payoutsLimit: String(payoutsLimit),
        auditPage: String(auditPage),
        auditLimit: String(auditLimit),
        paymentTab,
        search: managementSearch,
      });
      if (isForce) {
        params.set('force', 'true');
      }
      const res = await adminFetch(`/api/admin/finance?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load finance data.');
      const data = await res.json();
      setDoctors(data.doctors || []);
      setProviderPayouts(data.providerPayouts || []);
      setPaginatedPayouts(data.paginatedPayouts || []);
      setPayoutsTotalPages(data.payoutsTotalPages || 0);
      setAuditLogs(data.auditLogs || []);
      setAuditTotalPages(data.auditTotalPages || 0);
      setTransactions(data.transactions || []);
      setPaymentTransactions(data.paymentTransactions || []);
      setPaymentsTotalPages(data.paymentsTotalPages || 0);
      setTotalProviderEarnings(data.summary?.totalProviderEarnings || 0);
      setMonthlyRevenue(data.summary?.monthlyRevenue || 0);
      setSuccessfulPaymentsCount(data.summary?.successfulPaymentsCount || 0);
      setPendingPaymentsCount(data.summary?.pendingPaymentsCount || 0);
      setFailedPaymentsCount(data.summary?.failedPaymentsCount || 0);
      setRefundsCount(data.summary?.refundsCount || 0);
      setTotalRevenue(data.summary?.totalRevenue || 0);
      setTodayRevenue(data.summary?.todayRevenue || 0);
      setConsultationRevenue(data.summary?.consultationRevenue || 0);
      setMembershipRevenue(data.summary?.membershipRevenue || 0);

    } catch (err) {
      console.error('[Payouts Fetch Error]', err);
    }
    setPayoutLoading(false);
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      document.cookie = 'user_role=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC; SameSite=Lax';
      router.push('/');
    } catch (err) {
      console.error('[Logout Error]', err);
    }
  };

  const [approvingPayout, setApprovingPayout] = useState<any>(null);
  const [approvalRef, setApprovalRef] = useState('');
  const [approvalSubmitting, setApprovalSubmitting] = useState(false);
  const [copiedPayoutField, setCopiedPayoutField] = useState<string | null>(null);

  const handleCopyPayout = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedPayoutField(label);
    setTimeout(() => setCopiedPayoutField(null), 2000);
  };

  const handleMarkAsPaid = (payoutOrId: any, doctorName?: string, amount?: number) => {
    const rawId = typeof payoutOrId === 'string' ? payoutOrId : payoutOrId?.id;
    const resolvedPayout = typeof payoutOrId === 'object' ? payoutOrId : (providerPayouts.find(p => p.id === rawId) || {});
    const docObj = doctors.find(d => d.id === resolvedPayout.provider_id || d.doctor_id === resolvedPayout.provider_id || d.user_id === resolvedPayout.provider_id || d.provider_profile_id === resolvedPayout.provider_profile_id);
    const provObj = providers.find(p => p.provider_id === resolvedPayout.provider_id || p.provider_id === docObj?.id || p.provider_id === docObj?.doctor_id);

    let account = resolvedPayout.payout_account || docObj?.payout_account;
    if (!account && provObj?.bank_account_details) {
      const b = provObj.bank_account_details;
      if (b.account_number || b.accountNumber) {
        account = {
          account_type: 'bank_account',
          beneficiary_name: b.beneficiary_name || b.accountHolderName || provObj.full_name || doctorName,
          account_number: b.account_number || b.accountNumber,
          ifsc: b.ifsc || b.ifscCode,
          bank_name: b.bank_name || b.bankName,
        };
      } else if (provObj.upi_id || b.upi_id || b.upiId) {
        account = {
          account_type: 'vpa',
          beneficiary_name: provObj.full_name || doctorName,
          upi_id: provObj.upi_id || b.upi_id || b.upiId,
          vpa: provObj.upi_id || b.upi_id || b.upiId,
        };
      }
    }

    setApprovingPayout({
      id: rawId,
      provider_id: resolvedPayout.provider_id || docObj?.id,
      providerName: doctorName || resolvedPayout.provider_name || docObj?.name || provObj?.full_name || 'Provider',
      amount: amount || resolvedPayout.payout_amount || resolvedPayout.amount || 0,
      payout_account: account,
    });
    setApprovalRef('');
  };

  const handleConfirmPayoutApproval = async () => {
    if (!approvingPayout) return;
    setApprovalSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/provider-payouts', {
        method: 'PATCH',
        body: JSON.stringify({
          transactionId: approvingPayout.id,
          transactionStatus: 'paid',
          paymentReference: approvalRef.trim() || 'MANUAL_OFFLINE_SETTLED',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update transaction status.');
      alert('Withdrawal request successfully marked as paid!');
      setApprovingPayout(null);
      fetchPayoutsData(true);
    } catch (err: any) {
      alert('Error: ' + err.message);
    } finally {
      setApprovalSubmitting(false);
    }
  };

  const handleProcessRazorpayPayout = async (payoutId: string, providerName: string, amount: number) => {
    if (!adminUser) return;
    const confirmed = window.confirm(
      `Send ₹${amount} payout to ${providerName || 'the provider'} through RazorpayX?\n\nThe payout will stay PROCESSING until RazorpayX confirms success via webhook.`
    );
    if (!confirmed) return;

    try {
      const res = await adminFetch('/api/admin/payouts/process', {
        method: 'POST',
        body: JSON.stringify({ payoutId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to initiate RazorpayX payout.');
      }
      alert(`RazorpayX payout submitted. Payout ID: ${data.payout?.id || payoutId}`);
      fetchPayoutsData(true);
    } catch (err: any) {
      alert('Error initiating RazorpayX payout: ' + err.message);
    }
  };

  const handleRejectPayout = async (payoutId: string, providerName: string, amount: number) => {
    if (!adminUser) return;
    const reason = window.prompt(`Enter reason for rejecting withdrawal of ₹${amount} for ${providerName || 'provider'}:`, 'Administrative review rejection');
    if (reason === null) return;

    try {
      const res = await adminFetch('/api/admin/payouts/reject', {
        method: 'POST',
        body: JSON.stringify({ payoutId, reason: reason.trim() || 'Rejected by administrator' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reject payout.');
      }
      alert('Payout request rejected. Funds have been returned to the provider wallet balance.');
      fetchPayoutsData(true);
    } catch (err: any) {
      alert('Error rejecting payout: ' + err.message);
    }
  };

  const handleAdjustWallet = async () => {
    if (!adminUser || !adjustingProvider) return;
    const amountVal = parseFloat(adjustAmount);
    if (isNaN(amountVal) || amountVal === 0) {
      alert('Please enter a valid non-zero number for adjustment.');
      return;
    }
    if (!adjustReason.trim()) {
      alert('Please enter a reason for the adjustment.');
      return;
    }
    setAdjustSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/wallet/adjust', {
        method: 'POST',
        body: JSON.stringify({
          providerId: adjustingProvider.provider_id,
          amount: amountVal,
          reason: adjustReason.trim()
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to adjust wallet.');
      alert('Wallet adjusted successfully! ✅');
      setShowAdjustModal(false);
      setAdjustAmount('');
      setAdjustReason('');
      setAdjustingProvider(null);
      await fetchPayoutsData(true);
    } catch (err: any) {
      alert('Adjustment failed: ' + err.message);
    } finally {
      setAdjustSubmitting(false);
    }
  };

  useEffect(() => {
    if (selectedPatient?.patient_id) {
      fetchPatientLogs(selectedPatient.patient_id, selectedPatient.weight_kg);
      fetchPatientAssignment(selectedPatient.patient_id);
    } else { 
      setPatientLogs([]); 
      setCurrentAssignment(null);
    }
  }, [selectedPatient, adminUser]);

  const fetchPatientLogs = async (userId: string, startWeight: number) => {
    const res = await adminFetch(`/api/admin/patient-logs?userId=${encodeURIComponent(userId)}`);
    const payload = res.ok ? await res.json() : { logs: [] };
    const data = payload.logs || [];
      
    const startData = { day: 'Start', weight: parseFloat(startWeight as any) || 0 };
    
    if (data && data.length > 0) {
      const dbData = data.map((log: any) => {
        const dateObj = new Date(log.created_at);
        const formattedDate = `${dateObj.getDate()} ${dateObj.toLocaleString('default', { month: 'short' })}`;
        return { day: formattedDate, weight: parseFloat(log.weight_kg), calories: log.calories };
      });
      setPatientLogs([startData, ...dbData]);
    } else { 
      setPatientLogs([startData]); 
    }
  };

  const handlePrescription = async (type: string) => {
    if (type.toUpperCase() !== 'INJECTABLE') {
      alert('Only injectable medication is supported for new prescriptions.');
      return;
    }
    setPrescribeLoading(true);
    try {
      const response = await fetch('/api/prescribe', {
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patient_id: selectedPatient.patient_id, prescription_type: type }),
      });
      
      if (response.ok) {
        alert(`Prescription for ${type} Medicine placed successfully! ✅`);
        setSelectedPatient({...selectedPatient, prescription_type: type});
        fetchPatients();
      } else {
        alert("Failed to save prescription. Please try again.");
      }
    } catch (error) {
      alert("Network Error: Could not connect to the backend server.");
      console.error("[Admin API Error]", error);
    }
    setPrescribeLoading(false);
  };

  const hasLocalFood = selectedPatient?.local_food && selectedPatient.local_food.trim().length > 0;
  const hasWorkoutPref = selectedPatient?.workout_preference && selectedPatient.workout_preference.trim().length > 0;
  const selectedLabWork = selectedPatient?.medical_history?.lab_work || {};
  const selectedLabPreference = selectedLabWork.preference || selectedPatient?.lab_preference || 'none';
  const selectedLabReportUrl = selectedLabWork.report_url || selectedPatient?.lab_report_url || '';

  const handleAdminLabReportUpload = async (event: ChangeEvent<HTMLInputElement>, patient = selectedPatient) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !patient?.patient_id) return;

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      alert('Choose a PDF, JPG, or PNG lab report.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert('The lab report must be 10 MB or smaller.');
      return;
    }

    setLabReportUploading(true);
    setLabReportUploadingPatientId(patient.patient_id);
    setSelectedPatient(patient);
    try {
      const patientLabWork = patient.medical_history?.lab_work || {};
      const patientLabPreference = patientLabWork.preference || patient.lab_preference || 'none';
      const payload = new FormData();
      payload.append('patientId', patient.patient_id);
      payload.append('file', file);

      const res = await adminFetch('/api/admin/patients/lab-report', {
        method: 'POST',
        body: payload,
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Unable to upload lab report.');

      const updatedMedicalHistory = {
        ...(patient.medical_history || {}),
        lab_work: data.labWork,
      };
      const updatedPatient = {
        ...patient,
        medical_history: updatedMedicalHistory,
        lab_preference: data.labWork?.preference || patientLabPreference,
        lab_report_url: data.reportUrl,
      };
      setSelectedPatient(updatedPatient);
      setAssessments(current => current.map(item => item.patient_id === patient.patient_id ? updatedPatient : item));
      alert('Lab report uploaded successfully! Patient has been notified. ✅');
    } catch (err: any) {
      alert(err.message || 'Unable to upload lab report.');
    } finally {
      setLabReportUploading(false);
      setLabReportUploadingPatientId(null);
    }
  };
  const hasDietFitnessData = hasLocalFood || hasWorkoutPref;
  const activeView: AdminView =
    adminTab === 'dashboard' || adminTab === 'analytics' ? 'dashboard' :
    adminTab === 'patients' ? 'patients' :
    adminTab === 'providers' ? 'providers' :
    adminTab === 'doctors' ? 'doctors' :
    adminTab === 'appointments' || adminTab === 'video-consultations' ? 'connections' :
    adminTab === 'memberships' ? 'membership-plans' :
    adminTab === 'payments' ? 'payments' :
    adminTab === 'provider-wallets' ? 'provider-wallets' :
    adminTab === 'staff' || adminTab === 'dietitians' || adminTab === 'nutritionists' ? 'staff' :
    'placeholder';

  const todayKey = new Date().toISOString().split('T')[0];
  const consultationRows = connections || [];
  const scheduledStatuses = ['scheduled', 'calling', 'attended'];
  const completedStatuses = ['approved', 'rejected', 'completed'];
  const cancelledStatuses = ['cancelled', 'cancelled_by_doctor', 'cancelled_by_patient'];
  const pendingStatuses = ['scheduled', 'calling', 'attended', 'pending'];
  const isDashboardTab = adminTab === 'dashboard' || adminTab === 'analytics';
  const activePatients = isDashboardTab ? dashboardSummary.activePatients : assessments.filter(patient => patient.consultation_fee_paid || patient.booking_date || patient.membership_tier).length;
  const doctorsOnline = isDashboardTab ? dashboardSummary.doctorsOnline : doctors.filter(doc => {
    if (!doc.last_seen_at) return false;
    return Date.now() - new Date(doc.last_seen_at).getTime() <= 5 * 60 * 1000;
  }).length;
  const todaysConsultations = isDashboardTab ? dashboardSummary.todaysConsultations : consultationRows.filter(c => c.booking_date === todayKey).length;
  const activeVideoCalls = isDashboardTab ? dashboardSummary.activeVideoCalls : consultationRows.filter(c => c.status === 'calling').length;
  const completedConsultations = isDashboardTab ? dashboardSummary.completedConsultations : consultationRows.filter(c => completedStatuses.includes(String(c.status || '').toLowerCase())).length;
  const pendingConsultations = isDashboardTab ? dashboardSummary.pendingConsultations : consultationRows.filter(c => pendingStatuses.includes(String(c.status || '').toLowerCase())).length;
  const missedConsultations = isDashboardTab ? dashboardSummary.missedConsultations : consultationRows.filter(c => String(c.status || '').toLowerCase() === 'missed_by_patient').length;
  const cancelledConsultations = isDashboardTab ? dashboardSummary.cancelledConsultations : consultationRows.filter(c => cancelledStatuses.includes(String(c.status || '').toLowerCase())).length;
  const platformEarnings = isDashboardTab ? dashboardSummary.platformEarnings : Math.max(
    monthlyRevenue - transactions
      .filter(tx => tx.transaction_type === 'CONSULTATION_CREDIT' && tx.status === 'SUCCESS')
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0),
    0
  );
  const goldMembers = isDashboardTab ? dashboardSummary.goldMembers : assessments.filter(patient => String(patient.membership_tier || patient.plan || '').toLowerCase().includes('gold')).length;
  const silverMembers = isDashboardTab ? dashboardSummary.silverMembers : assessments.filter(patient => String(patient.membership_tier || patient.plan || '').toLowerCase().includes('silver')).length;
  const formatDayKey = (date: Date) => date.toISOString().split('T')[0];
  const formatShortDay = (dateKey: string) => new Date(`${dateKey}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  const last14Days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (13 - index));
    return formatDayKey(date);
  });
  const last30Days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (29 - index));
    return formatDayKey(date);
  });
  const revenueOverviewData = (isDashboardTab && dashboardCharts?.revenueOverview)
    ? dashboardCharts.revenueOverview
    : last14Days.map(day => ({
        day: formatShortDay(day),
        revenue: paymentTransactions
          .filter(payment => ['success', 'paid'].includes(String(payment.status || '').toLowerCase()) && formatDayKey(new Date(payment.created_at)) === day)
          .reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
      }));
  const dailyConsultationsData = (isDashboardTab && dashboardCharts?.dailyConsultations)
    ? dashboardCharts.dailyConsultations
    : last14Days.map(day => ({
        day: formatShortDay(day),
        consultations: consultationRows.filter(c => c.booking_date === day).length,
      }));
  const membershipDistributionData = (isDashboardTab && dashboardCharts?.membershipDistribution)
    ? dashboardCharts.membershipDistribution
    : [
        { name: 'Multi-Cycle Programs', value: goldMembers, color: '#0D9488' },
        { name: 'Single Cycle Starter', value: silverMembers, color: '#0F172A' },
        { name: 'Not Selected', value: Math.max(assessments.length - goldMembers - silverMembers, 0), color: '#CBD5E1' },
      ].filter(item => item.value > 0);
  const doctorWorkloadData = (isDashboardTab && dashboardCharts?.doctorWorkload)
    ? dashboardCharts.doctorWorkload
    : doctors
        .map(doc => ({
          name: doc.full_name || `Dr. ${String(doc.doctor_id || '').slice(0, 6)}`,
          consultations: consultationRows.filter(c => c.doctor_id === doc.doctor_id).length,
        }))
        .filter(item => item.consultations > 0)
        .sort((a, b) => b.consultations - a.consultations)
        .slice(0, 8);
  const consultationStatusData = (isDashboardTab && dashboardCharts?.consultationStatus)
    ? dashboardCharts.consultationStatus
    : [
        { name: 'Completed', value: completedConsultations, color: '#0D9488' },
        { name: 'Pending / Scheduled', value: pendingConsultations, color: '#D97706' },
        { name: 'Missed', value: missedConsultations, color: '#DC2626' },
        { name: 'Cancelled', value: cancelledConsultations, color: '#94A3B8' },
      ].filter(item => item.value > 0);
  const patientGrowthData = (isDashboardTab && dashboardCharts?.patientGrowth)
    ? dashboardCharts.patientGrowth
    : last30Days.map(day => ({
        day: formatShortDay(day),
        patients: assessments.filter(patient => patient.created_at && new Date(patient.created_at).getTime() <= new Date(`${day}T23:59:59`).getTime()).length,
      }));
  const revenueVsPayoutData = (isDashboardTab && dashboardCharts?.revenueVsPayout)
    ? dashboardCharts.revenueVsPayout
    : last14Days.map(day => ({
        day: formatShortDay(day),
        revenue: paymentTransactions
          .filter(payment => ['success', 'paid'].includes(String(payment.status || '').toLowerCase()) && formatDayKey(new Date(payment.created_at)) === day)
          .reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
        payouts: transactions
          .filter(tx => tx.created_at && tx.type === 'CONSULTATION_PAYOUT' && formatDayKey(new Date(tx.created_at)) === day)
          .reduce((sum, tx) => sum + Number(tx.amount || 0), 0),
      }));
  const displayTotalPatients = isDashboardTab ? dashboardSummary.totalPatients : (assessments.length || dashboardSummary.totalPatients || 0);
  const displayTotalDoctors = isDashboardTab ? dashboardSummary.totalDoctors : (doctors.length || dashboardSummary.totalDoctors || 0);
  const patientsWaiting = isDashboardTab ? (dashboardSummary.patientsWaiting || 0) : assessments.filter(patient => patient.consultation_fee_paid && !patient.booking_date).length;
  const recentActivities = isDashboardTab ? dashboardRecentActivities : [
    ...consultationRows.map(c => ({
      id: `consultation-${c.id}`,
      at: c.created_at || `${c.booking_date || todayKey}T00:00:00`,
      title: c.status === 'approved' || c.status === 'rejected' || c.status === 'completed' ? 'Doctor completed consultation' : c.status?.includes('cancelled') ? 'Appointment cancellation' : 'Patient booking',
      detail: `${c.patient_name || 'Patient'} with ${c.doctor_name || 'assigned doctor'}${c.booking_date ? ` on ${c.booking_date}` : ''}`,
      tone: c.status?.includes('cancelled') ? 'red' : completedStatuses.includes(String(c.status || '').toLowerCase()) ? 'green' : 'orange',
    })),
    ...paymentTransactions.map(payment => ({
      id: `payment-${payment.id || payment.transaction_id}`,
      at: payment.created_at,
      title: String(payment.payment_type || '').includes('membership') ? 'Membership purchase' : Number(payment.amount || 0) < 0 ? 'Refund issued' : 'Payment received',
      detail: `${payment.membership_tier || payment.payment_type || 'Payment'} · ₹${Number(payment.amount || 0).toLocaleString('en-IN')}`,
      tone: Number(payment.amount || 0) < 0 ? 'red' : String(payment.payment_type || '').includes('membership') ? 'blue' : 'green',
    })),
    ...transactions.map(tx => ({
      id: `wallet-${tx.id}`,
      at: tx.created_at,
      title: tx.type === 'CONSULTATION_PAYOUT' ? 'Wallet payout' : tx.type === 'withdrawal' ? 'Wallet withdrawal' : 'Wallet transaction',
      detail: `Doctor wallet · ₹${Number(tx.amount || 0).toLocaleString('en-IN')} · ${tx.payout_status || tx.status || 'pending'}`,
      tone: tx.payout_status === 'FAILED' ? 'red' : 'amber',
    })),
  ]
    .filter(activity => activity.at)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 12);
  const liveOperations = [
    { label: 'Doctors Online', value: doctorsOnline, icon: Stethoscope, tone: 'green' },
    { label: 'Active Video Calls', value: activeVideoCalls, icon: Video, tone: 'orange' },
    { label: 'Patients Waiting', value: patientsWaiting, icon: Users, tone: 'amber' },
    { label: "Today's Appointments", value: todaysConsultations, icon: Calendar, tone: 'blue' },
    { label: 'Missed Consultations', value: missedConsultations, icon: AlertCircle, tone: 'red' },
    { label: 'Cancelled Consultations', value: cancelledConsultations, icon: XCircle, tone: 'red' },
  ];
  const normalizedSearch = managementSearch.trim().toLowerCase();
  const getPatientName = (patient: any) => patient.full_name || `${patient.first_name || ''} ${patient.last_name || ''}`.trim() || 'Patient';
  const getPatientMembership = (patient: any) => String(patient.membership_tier || patient.plan || 'Not Selected');
  const filteredPatients = assessments.filter(patient => {
    const name = getPatientName(patient).toLowerCase();
    const matchesSearch = !normalizedSearch || name.includes(normalizedSearch) || String(patient.phone_number || '').includes(normalizedSearch);
    const matchesEligibility = eligibilityFilter === 'all' || String(Boolean(patient.is_eligible)) === eligibilityFilter;
    const membership = getPatientMembership(patient).toLowerCase();
    const matchesMembership = membershipFilter === 'all' || membership.includes(membershipFilter);
    const isPaid = Boolean(patient.consultation_fee_paid);
    const matchesPayment = paymentFilter === 'all' || (paymentFilter === 'paid' ? isPaid : !isPaid);
    const hasAppointment = Boolean(patient.booking_date || patient.booking_time);
    const matchesAppointment = appointmentFilter === 'all' || (appointmentFilter === 'scheduled' ? hasAppointment : !hasAppointment);

    const labWork = patient?.medical_history?.lab_work || {};
    const labPref = labWork.preference || patient?.lab_preference || 'none';
    const hasReport = Boolean(labWork.report_url || patient?.lab_report_url);
    const matchesLab =
      labFilter === 'all'
        ? true
        : labFilter === 'third_party'
        ? labPref === 'third_party'
        : labFilter === 'pending_report'
        ? labPref === 'third_party' && !hasReport
        : labFilter === 'completed_report'
        ? hasReport
        : labFilter === 'upload'
        ? labPref === 'upload'
        : labFilter === 'skip'
        ? labPref === 'skip'
        : true;

    return matchesSearch && matchesEligibility && matchesMembership && matchesPayment && matchesAppointment && matchesLab;
  });

  const homeLabOrders = assessments.filter(p => {
    const labWork = p.medical_history?.lab_work || {};
    return (labWork.preference || p.lab_preference) === 'third_party';
  });
  const homeLabOrdersCount = homeLabOrders.length;
  const homeLabPendingCount = homeLabOrders.filter(p => {
    const labWork = p.medical_history?.lab_work || {};
    return !Boolean(labWork.report_url || p.lab_report_url);
  }).length;

  const handleExportLabOrders = () => {
    const targets = assessments.filter(p => {
      const labWork = p.medical_history?.lab_work || {};
      const pref = labWork.preference || p.lab_preference || 'none';
      const hasReport = Boolean(labWork.report_url || p.lab_report_url);
      if (labFilter === 'pending_report') return pref === 'third_party' && !hasReport;
      if (labFilter === 'completed_report') return hasReport;
      if (labFilter === 'upload') return pref === 'upload';
      return pref === 'third_party';
    });

    if (targets.length === 0) {
      alert('No matching lab collection requests found to export.');
      return;
    }

    const headers = [
      'Patient ID',
      'Patient Name',
      'Phone Number',
      'Age',
      'Gender',
      'Collection Address',
      'City',
      'PIN Code',
      'Test Request Type',
      'Report Status',
      'Assigned Doctor',
      'Registration Date',
      'Consultation Booking',
    ];

    const rows = targets.map(p => {
      const labWork = p.medical_history?.lab_work || {};
      const pref = labWork.preference || p.lab_preference || 'none';
      const hasReport = Boolean(labWork.report_url || p.lab_report_url);
      const name = getPatientName(p);
      const phone = p.phone_number || p.phone || '';
      const age = p.age || '';
      const gender = p.biological_gender || p.gender || '';
      const address = (labWork.collection_address || p.address || '').replace(/"/g, '""');
      const city = (labWork.collection_city || '').replace(/"/g, '""');
      const pincode = labWork.collection_pincode || '';
      const status = hasReport ? 'Report Uploaded' : 'Doorstep Sample Pending';
      const booking = p.booking_date ? `${p.booking_date} ${p.booking_time || ''}`.trim() : 'Not booked';
      const date = p.created_at ? new Date(p.created_at).toLocaleDateString() : '';
      const doc = p.assigned_doctor_name || 'Unassigned';

      return [
        `"${p.patient_id || p.id || ''}"`,
        `"${name.replace(/"/g, '""')}"`,
        `"${phone}"`,
        `"${age}"`,
        `"${gender}"`,
        `"${address}"`,
        `"${city}"`,
        `"${pincode}"`,
        `"${pref === 'third_party' ? 'Home Sample Collection' : pref}"`,
        `"${status}"`,
        `"${doc}"`,
        `"${date}"`,
        `"${booking}"`,
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `8liv_lab_collection_orders_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  const filteredDoctors = doctors.filter(doc => {
    const text = `${doc.full_name || ''} ${doc.specialty || ''} ${doc.specialization || ''}`.toLowerCase();
    return !normalizedSearch || text.includes(normalizedSearch);
  });
  const filteredAppointments = consultationRows.filter(item => {
    const text = `${item.patient_name || ''} ${item.doctor_name || ''} ${item.status || ''} ${item.booking_date || ''}`.toLowerCase();
    const matchesSearch = !normalizedSearch || text.includes(normalizedSearch);
    const status = String(item.status || '').toLowerCase();
    const matchesStatus = appointmentFilter === 'all' || status === appointmentFilter;
    return matchesSearch && matchesStatus;
  });
  const consultationPayments = paymentTransactions.filter(payment => payment.payment_type === 'consultation');
  const membershipPayments = paymentTransactions.filter(payment => ['membership', 'combined'].includes(payment.payment_type));
  const refunds = paymentTransactions.filter(payment => Number(payment.amount || 0) < 0 || String(payment.status || '').toLowerCase().includes('refund'));
  const razorpayTransactions = paymentTransactions.filter(payment => String(payment.payment_provider || '').toLowerCase().includes('razorpay'));
  const successfulPayments = paymentTransactions.filter(payment => ['success', 'paid', 'captured'].includes(String(payment.status || '').toLowerCase()));
  const pendingPayments = paymentTransactions.filter(payment => ['pending', 'created', 'authorized'].includes(String(payment.status || '').toLowerCase()));
  const failedPayments = paymentTransactions.filter(payment => ['failed', 'cancelled', 'declined'].includes(String(payment.status || '').toLowerCase()));
  const paymentRows = paymentTransactions.filter(payment => {
    const status = String(payment.status || '').toLowerCase();
    const type = String(payment.payment_type || '').toLowerCase();
    const matchesTab =
      paymentTab === 'all' ||
      (paymentTab === 'consultation' && type === 'consultation') ||
      (paymentTab === 'membership' && ['membership', 'combined'].includes(type)) ||
      (paymentTab === 'refunds' && (Number(payment.amount || 0) < 0 || status.includes('refund'))) ||
      (paymentTab === 'failed' && ['failed', 'cancelled', 'declined'].includes(status));
    const patient = assessments.find(item => item.patient_id === payment.patient_id || item.id === payment.patient_id);
    const text = `${payment.id || ''} ${payment.transaction_id || ''} ${payment.payment_type || ''} ${payment.status || ''} ${patient ? getPatientName(patient) : ''}`.toLowerCase();
    return matchesTab && (!normalizedSearch || text.includes(normalizedSearch));
  });
  const providerRoles = ['doctor', 'dietitian', 'nutritionist', 'fitness_coach'];
  const providerRows = [
    ...providers.map(provider => {
      const wallet = doctors.find(doc => 
        doc.doctor_id === provider.provider_id || 
        doc.id === provider.provider_id || 
        doc.user_id === provider.provider_id || 
        doc.provider_profile_id === provider.provider_id
      ) || {};
      return {
        ...provider,
        provider_id: provider.provider_id,
        name: provider.full_name || provider.name || provider.email || 'Provider',
        specialization: provider.specialization || 'Clinical support',
        balance: Number(wallet.balance || 0),
        pending_balance: Number(wallet.pending_balance || 0),
        total_paid: Number(wallet.total_paid || 0),
        total_earned: Number(wallet.total_earned || 0),
      };
    }),
    ...doctors
      .filter(doc => !providers.some(provider =>
        provider.provider_id === doc.doctor_id ||
        provider.provider_id === doc.id ||
        provider.provider_id === doc.user_id ||
        provider.provider_id === doc.provider_profile_id
      ))
      .map(doc => ({
        ...doc,
        role: doc.role || 'doctor',
        provider_id: doc.doctor_id || doc.user_id || doc.id,
        provider_profile_id: doc.provider_profile_id || doc.id,
        name: doc.full_name || doc.name || `${doc.first_name || ''} ${doc.last_name || ''}`.trim() || doc.email || doc.role || 'Provider',
        specialization: doc.specialty || doc.specialization || doc.role || 'Clinical Support',
        balance: Number(doc.balance || 0),
        pending_balance: Number(doc.pending_balance || 0),
        total_paid: Number(doc.total_paid || 0),
        total_earned: Number(doc.total_earned || 0),
      })),
    ...allStaff
      .filter(staff => providerRoles.includes(String(staff.role || '').toLowerCase()) && !doctors.some(doc => doc.doctor_id === staff.id || doc.id === staff.id) && !providers.some(provider => provider.provider_id === staff.id))
      .map(staff => {
        const wallet = doctors.find(doc => doc.doctor_id === staff.id || doc.id === staff.id || doc.user_id === staff.id) || {};
        return {
          ...staff,
          provider_id: staff.id,
          name: `${staff.first_name || ''} ${staff.last_name || ''}`.trim() || staff.email || 'Provider',
          specialization: staff.specialization || staff.role || 'Clinical support',
          balance: Number(wallet.balance || 0),
          pending_balance: Number(wallet.pending_balance || 0),
          total_paid: Number(wallet.total_paid || 0),
          total_earned: Number(wallet.total_earned || 0),
        };
      }),
  ].filter(provider => {
    const role = String(provider.role || '').toLowerCase();
    const ALL_PENDING = ['PENDING', 'PROCESSING', 'INITIATED', 'REQUESTED', 'APPROVED'];
    const matchesProvider = (p: any) =>
      p.provider_id === provider.provider_id ||
      p.provider_profile_id === provider.provider_id ||
      p.provider_profile_id === provider.provider_profile_id;
    const pending = providerPayouts.some(p => matchesProvider(p) && ALL_PENDING.includes(String(p.payout_status || '').toUpperCase()));
    const failed = providerPayouts.some(p => matchesProvider(p) && p.payout_status === 'FAILED');
    const paid = providerPayouts.some(p => matchesProvider(p) && p.payout_status === 'COMPLETED');
    const matchesFilter =
      providerFilter === 'all' ||
      providerFilter === role ||
      (providerFilter === 'pending' && pending) ||
      (providerFilter === 'paid' && paid) ||
      (providerFilter === 'failed' && failed);
    const text = `${provider.name || ''} ${provider.role || ''} ${provider.specialization || ''}`.toLowerCase();
    return matchesFilter && (!normalizedSearch || text.includes(normalizedSearch));
  });

  const ALL_PENDING_STATUSES = ['PENDING', 'PROCESSING', 'INITIATED', 'REQUESTED', 'APPROVED'];
  const paginatedProviderRows = providerRows.slice((providersPage - 1) * providersLimit, providersPage * providersLimit);
  const providersTotalPages = Math.ceil(providerRows.length / providersLimit) || 1;
  const processedPayouts = providerPayouts
    .filter(p => p.payout_status === 'COMPLETED')
    .reduce((sum, p) => sum + Number(p.payout_amount || 0), 0);
  const failedPayouts = providerPayouts.filter(p => p.payout_status === 'FAILED').length;
  const walletBalance = providerRows.reduce((sum, provider) => sum + Number(provider.balance || 0), 0);
  const pendingPayouts = providerPayouts
    .filter(p => ALL_PENDING_STATUSES.includes(String(p.payout_status || '').toUpperCase()))
    .reduce((sum, p) => sum + Number(p.payout_amount || 0), 0);
  const providersAwaitingSettlement = providerRows.filter(provider =>
    providerPayouts.some(p =>
      (p.provider_id === provider.provider_id || p.provider_profile_id === provider.provider_id || p.provider_profile_id === provider.provider_profile_id) &&
      ALL_PENDING_STATUSES.includes(String(p.payout_status || '').toUpperCase())
    )
  ).length;

  const membershipMembers = assessments.filter(patient => Boolean(patient.membership_tier || patient.plan));
  const newMembershipsThisMonth = membershipMembers.filter(patient => patient.created_at && new Date(patient.created_at).getTime() >= new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()).length;
  const conversionRate = displayTotalPatients ? Math.round((membershipMembers.length / displayTotalPatients) * 100) : 0;

  const navSections = [
    { title: 'Dashboard', items: [{ id: 'dashboard', label: 'Dashboard', icon: HomeIcon }] },
    {
      title: 'User Management',
      items: [
        { id: 'patients', label: 'Patients', icon: Users },
        { id: 'providers', label: 'Providers', icon: Stethoscope },
        { id: 'staff', label: 'Staff & Care Team', icon: UserCheck },
      ],
    },
    {
      title: 'Operations',
      items: [
        { id: 'appointments', label: 'Appointments', icon: Calendar },
        { id: 'video-consultations', label: 'Video Consultations', icon: Video },
        { id: 'coaching-sessions', label: 'Coaching Attendance', icon: Users },
        { id: 'payments', label: 'Payments', icon: DollarSign },
        { id: 'provider-wallets', label: 'Provider Wallets', icon: Wallet },
      ],
    },
    {
      title: 'Clinical Prescriptions',
      items: [
        { id: 'prescription-fulfilment', label: 'Prescriptions', icon: FileText },
      ],
    },
    {
      title: 'Business',
      items: [
        { id: 'memberships', label: 'Membership Plans', icon: BadgeCheck },
        { id: 'analytics', label: 'Analytics', icon: TrendingUp },
        { id: 'reports', label: 'Reports', icon: FileText },
      ],
    },
    {
      title: 'System',
      items: [
        { id: 'notifications', label: 'Notifications', icon: AlertCircle },
        { id: 'audit-logs', label: 'Audit Logs', icon: ShieldCheck },
        { id: 'platform-settings', label: 'Platform Settings', icon: GitMerge },
      ],
    },
  ];

  const placeholderTitles: Record<string, string> = {
    reports: 'Reports',
    notifications: 'Notifications',
    'audit-logs': 'Audit Logs',
    'platform-settings': 'Platform Settings',
    'admin-profile': 'Admin Profile',
  };
  const settingsGroups = [
    {
      title: 'Commercial Rules',
      description: 'Pricing, payouts, and margin controls for the first consultation and care team payouts.',
      items: [
        { label: 'Consultation Fee', value: `Rs ${commercialRules.consultationFee}`, helper: 'Initial endocrinologist consultation charged to patients.' },
        { label: 'Doctor Payout', value: `Rs ${commercialRules.doctorPayout}`, helper: 'Credited only after completed attended consultation.' },
        { label: 'Dietitian Payout', value: `Rs ${commercialRules.dietitianPayout}`, helper: 'Used for post-plan care team compensation.' },
        { label: 'Nutritionist Payout', value: `Rs ${commercialRules.dietitianPayout}`, helper: 'Applied to nutrition support sessions.' },
        { label: 'Fitness Coach Payout', value: `Rs ${commercialRules.fitnessCoachPayout}`, helper: 'Applied to fitness coach sessions.' },
        { label: 'Platform Commission', value: `Rs ${commercialRules.platformCommission}`, helper: 'Consultation fee minus doctor payout.' },
      ],
    },
    {
      title: 'Integrations',
      description: 'Operational services used for payments, video consultation, and outbound communication.',
      items: [
        { label: 'SMTP', value: 'Email delivery', helper: 'Host, port, sender identity, and transactional email credentials.' },
        { label: 'Razorpay', value: 'Payments + RazorpayX', helper: 'Patient collections, refunds, doctor payouts, and webhooks.' },
        { label: 'Stream Video', value: 'Video provider', helper: 'Secure meeting provider for patient-provider consultations.' },
      ],
    },
    {
      title: 'Notification Templates',
      description: 'Reusable message templates for appointments, payments, plans, and operational alerts.',
      items: [
        { label: 'Booking Confirmed', value: 'Patient + Doctor', helper: 'Appointment details, receipt link, and calendar prompt.' },
        { label: 'Join Reminder', value: '15 minutes before', helper: 'Sent before secure video join access opens.' },
        { label: 'Plan Selection', value: 'Post consultation', helper: 'Prompt after doctor completes the consultation.' },
        { label: 'Payout Update', value: 'Doctor', helper: 'Wallet credit, RazorpayX processing, and payout status changes.' },
      ],
    },
  ];
  const reportCards = [
    { title: 'Revenue Report', metric: `Rs ${Number(monthlyRevenue ?? 0).toLocaleString('en-IN')}`, detail: 'Collections, refunds, plan revenue, and platform earnings.', icon: Wallet, tone: 'blue' },
    { title: 'Consultation Report', metric: consultationRows.length || todaysConsultations, detail: 'Scheduled, completed, missed, cancelled, and active consultations.', icon: Calendar, tone: 'orange' },
    { title: 'Doctor Performance', metric: displayTotalDoctors, detail: 'Assigned cases, completion rate, no-shows, and payout readiness.', icon: Stethoscope, tone: 'green' },
    { title: 'Care Programs Report', metric: goldMembers + silverMembers, detail: 'Active care programs, conversion rate, and subscription health.', icon: BadgeCheck, tone: 'amber' },
    { title: 'Patient Growth', metric: displayTotalPatients, detail: 'New patients, eligibility funnel, and active patient progression.', icon: TrendingUp, tone: 'red' },
  ];
  const notificationCards = [
    { title: 'Broadcast Email', audience: 'All eligible users', detail: 'Send campaign or operational email through SMTP templates.', icon: FileText, tone: 'blue' },
    { title: 'Push Notifications', audience: 'Mobile and web', detail: 'Appointment reminders, plan prompts, and status alerts.', icon: AlertCircle, tone: 'orange' },
    { title: 'SMS', audience: 'High priority', detail: 'Payment, booking, cancellation, and join reminders.', icon: PhoneOff, tone: 'amber' },
    { title: 'Patient-only', audience: `${displayTotalPatients} patients`, detail: 'Target onboarding, appointment, plan, and receipt messages.', icon: Users, tone: 'green' },
    { title: 'Doctor-only', audience: `${displayTotalDoctors} doctors`, detail: 'Target consultation, wallet, payout, and schedule updates.', icon: Stethoscope, tone: 'red' },
  ];
  const auditLogRows = [
    ...recentActivities.map(activity => ({
      id: activity.id,
      category: activity.title.includes('Payment') || activity.title.includes('purchase') || activity.title.includes('Refund') ? 'Payments' :
        activity.title.includes('booking') || activity.title.includes('consultation') || activity.title.includes('cancellation') ? 'Appointments' :
        activity.title.includes('Wallet') ? 'Doctor actions' : 'Admin actions',
      event: activity.title,
      actor: 'System',
      detail: activity.detail,
      at: activity.at,
      tone: activity.tone,
    })),
    { id: 'audit-login', category: 'Login', event: 'Admin session verified', actor: adminUser?.email || 'Admin', detail: 'Secure admin portal access granted.', at: new Date().toISOString(), tone: 'blue' },
    { id: 'audit-settings', category: 'System settings changes', event: 'Settings module opened', actor: adminUser?.email || 'Admin', detail: 'Platform configuration is available for controlled updates.', at: new Date().toISOString(), tone: 'amber' },
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 18);
  const kpiCards = [
    { label: 'Total Patients', value: displayTotalPatients, icon: Users, tone: 'orange' },
    { label: 'Active Patients', value: activePatients, icon: UserCheck, tone: 'green' },
    { label: 'Total Doctors', value: displayTotalDoctors, icon: Stethoscope, tone: 'blue' },
    { label: 'Doctors Online', value: doctorsOnline, icon: Activity, tone: 'green' },
    { label: "Today's Consultations", value: todaysConsultations, icon: Calendar, tone: 'amber' },
    { label: 'Active Video Calls', value: activeVideoCalls, icon: Video, tone: 'orange' },
    { label: 'Completed Consultations', value: completedConsultations, icon: CheckCircle2, tone: 'green' },
    { label: 'Pending Consultations', value: pendingConsultations, icon: Clock, tone: 'amber' },
    { label: 'Missed Consultations', value: missedConsultations, icon: AlertCircle, tone: 'red' },
    { label: 'Cancelled Consultations', value: cancelledConsultations, icon: XCircle, tone: 'red' },
    { label: 'Monthly Revenue', value: `₹${Number(monthlyRevenue ?? 0).toLocaleString('en-IN')}`, icon: Wallet, tone: 'blue' },
    { label: 'Platform Earnings', value: `₹${Number(platformEarnings ?? 0).toLocaleString('en-IN')}`, icon: TrendingUp, tone: 'green' },
    { label: 'Pending Payouts', value: `₹${Number(pendingPayouts ?? 0).toLocaleString('en-IN')}`, icon: DollarSign, tone: 'amber' },
    { label: 'Multi-Cycle Members', value: goldMembers, icon: BadgeCheck, tone: 'orange' },
    { label: 'Starter Members', value: silverMembers, icon: ShieldCheck, tone: 'blue' },
  ];
  const toneClasses: Record<string, string> = {
    orange: 'bg-[#C4622D]/10 text-[#C4622D]',
    green: 'bg-[#5C7A6B]/12 text-[#5C7A6B]',
    amber: 'bg-[#D89A3D]/12 text-[#B7792F]',
    red: 'bg-[#D96A6A]/12 text-[#B94D4D]',
    blue: 'bg-[#1A1F36]/8 text-[#1A1F36]',
  };

  if (authChecking) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-900">
        <div className="relative">
          <div className="w-16 h-16 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
        </div>
        <p className="text-lg font-black text-slate-300 mt-6 tracking-wide">Verifying credentials...</p>
      </div>
    );
  }

  if (authError) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-955 p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-[2.5rem] p-10 shadow-2xl text-center space-y-6">
          <div className="w-16 h-16 bg-rose-500/10 text-rose-500 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <AlertCircle className="w-8 h-8"/>
          </div>
          <div>
            <h3 className="text-2xl font-black text-white tracking-tight">Security Alert</h3>
            <p className="text-slate-400 text-sm font-semibold mt-3 leading-relaxed">{authError}</p>
          </div>
          <div className="pt-2 flex flex-col gap-3">
            <button
              onClick={() => router.push('/')}
              className="w-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-black py-4 px-6 rounded-2xl transition-all shadow-lg hover:-translate-y-0.5 active:scale-95 text-sm"
            >
              Go to Homepage
            </button>
            <button
              onClick={handleLogout}
              className="w-full bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-3 px-6 rounded-2xl text-sm transition-all"
            >
              Logout / Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-50">
        <div className="relative">
          <div className="w-16 h-16 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
          <div className="w-8 h-8 border-4 border-violet-100 border-t-violet-500 rounded-full animate-spin absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 direction-reverse"></div>
        </div>
        <p className="text-lg font-black text-slate-600 mt-6 tracking-wide">Loading Admin System...</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#F5F0EB] overflow-hidden font-sans text-[#1A1F36] selection:bg-[#C4622D]/15 selection:text-[#1A1F36] relative">
      
      {/* ── BACKGROUND DECORATIONS ── */}

      {/* Mobile Sidebar Slide-out Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          {/* Overlay */}
          <div 
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileSidebarOpen(false)}
          />
          {/* Sidebar Drawer */}
          <div className="relative z-55 w-[272px] h-full bg-[#1A1F36] flex flex-col shadow-2xl animate-slide-in">
            <button
              onClick={() => setMobileSidebarOpen(false)}
              className="absolute top-4 right-4 z-50 p-1.5 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="p-5 border-b border-white/10 bg-[#11162A]">
              <h1 className="text-xl font-black tracking-tight flex items-center gap-3"><ShieldCheck className="w-6 h-6 text-[#C4622D]"/> 8liv Admin</h1>
              <p className="text-[#D8E6DE] text-xs mt-2 font-black tracking-[0.18em] uppercase">Healthcare Operations Center</p>
            </div>

            {/* Navigation Menu */}
            <div className="flex-1 flex flex-col py-4 px-3 gap-4 overflow-y-auto custom-scrollbar">
              {navSections.map((section, sectionIndex) => (
                <div key={section.title || sectionIndex} className="space-y-1">
                  {section.title && (
                    <p className="px-3 py-2 text-[10px] font-black uppercase tracking-[0.18em] text-[#D8E6DE]/60">{section.title}</p>
                  )}
                  {section.items.map(item => {
                    const isActive = adminTab === item.id;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          openAdminTab(item.id as AdminTab);
                          setSelectedPatient(null);
                          if (item.id === 'doctors') setSelectedDoctor(null);
                          if (item.id === 'appointments' || item.id === 'video-consultations') { setSelectedConnection(null); fetchConnections(); }
                          setMobileSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-bold transition-all rounded-xl border-l-4 ${
                          isActive
                            ? 'bg-[#F5F0EB] text-[#1A1F36] border-[#C4622D] shadow-sm'
                            : 'border-transparent text-white/75 hover:bg-white/8 hover:text-white hover:border-[#C4622D]/60'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${isActive ? 'text-[#C4622D]' : 'text-[#D8E6DE]'}`} />
                        {item.label}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-white/10 bg-[#11162A]">
              <div className="mb-3 flex items-center gap-3 rounded-2xl bg-white/5 p-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#C4622D] to-[#D89A3D] text-sm font-black text-white">
                  {(adminUser?.email || 'A').slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-black text-white">{adminUser?.email?.split('@')[0] || 'Admin'}</p>
                  <p className="text-[10px] font-black uppercase tracking-widest text-[#D8E6DE]/70">Administrator</p>
                </div>
              </div>
              <button
                onClick={() => { setAdminTab('platform-settings'); setMobileSidebarOpen(false); }}
                className="mb-2 w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold text-white/85 hover:bg-white/8 hover:text-white transition-colors border border-white/10"
              >
                <GitMerge className="w-4 h-4"/> Settings
              </button>
              <button 
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold text-white hover:bg-[#D96A6A]/20 hover:text-white transition-colors border border-white/10"
              >
                <LogOut className="w-4 h-4"/> Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── LEFT SIDEBAR ── */}
      <motion.div 
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5 }}
        className="hidden lg:flex w-[272px] shrink-0 bg-[#1A1F36] text-white border-r border-[#1A1F36] flex flex-col shadow-[10px_0_30px_rgba(26,31,54,0.18)] z-20"
      >
        <div className="p-5 border-b border-white/10 bg-[#11162A]">
          <h1 className="text-xl font-black tracking-tight flex items-center gap-3"><ShieldCheck className="w-6 h-6 text-[#C4622D]"/> 8liv Admin</h1>
          <p className="text-[#D8E6DE] text-xs mt-2 font-black tracking-[0.18em] uppercase">Healthcare Operations Center</p>
        </div>

        {/* Navigation Menu */}
        <div className="flex-1 flex flex-col py-4 px-3 gap-4 overflow-y-auto custom-scrollbar">
          {navSections.map((section, sectionIndex) => (
            <div key={section.title || sectionIndex} className="space-y-1">
              {section.title && (
                <p className="px-3 py-2 text-[10px] font-black uppercase tracking-[0.18em] text-[#D8E6DE]/60">{section.title}</p>
              )}
              {section.items.map(item => {
                const isActive = adminTab === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      openAdminTab(item.id as AdminTab);
                      setSelectedPatient(null);
                      if (item.id === 'doctors') setSelectedDoctor(null);
                      if (item.id === 'appointments' || item.id === 'video-consultations') { setSelectedConnection(null); fetchConnections(); }
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-bold transition-all rounded-xl border-l-4 ${
                      isActive
                        ? 'bg-[#F5F0EB] text-[#1A1F36] border-[#C4622D] shadow-sm'
                        : 'border-transparent text-white/75 hover:bg-white/8 hover:text-white hover:border-[#C4622D]/60'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-[#C4622D]' : 'text-[#D8E6DE]'}`} />
                    {item.label}
                  </button>
                )
              })}
            </div>
          ))}
        </div>

        <div className="p-4 border-t border-white/10 bg-[#11162A]">
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-white/5 p-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#C4622D] to-[#D89A3D] text-sm font-black text-white">
              {(adminUser?.email || 'A').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-black text-white">{adminUser?.email?.split('@')[0] || 'Admin'}</p>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#D8E6DE]/70">Administrator</p>
            </div>
          </div>
          <button
            onClick={() => setAdminTab('platform-settings')}
            className="mb-2 w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold text-white/85 hover:bg-white/8 hover:text-white transition-colors border border-white/10"
          >
            <GitMerge className="w-4 h-4"/> Settings
          </button>
          <button 
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold text-white hover:bg-[#D96A6A]/20 hover:text-white transition-colors border border-white/10"
          >
            <LogOut className="w-4 h-4"/> Logout
          </button>
        </div>
      </motion.div>

      {/* ── RIGHT MAIN AREA ── */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.5 }}
        className="flex-1 overflow-y-auto relative z-10 custom-scrollbar bg-[#F5F0EB]"
      >
        {/* Mobile Header Bar */}
        <div className="lg:hidden flex items-center justify-between bg-[#1A1F36] text-white px-5 py-4 border-b border-white/10 shadow-md">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="p-1.5 hover:bg-white/10 rounded-xl transition-colors"
            >
              <Menu className="w-6 h-6 text-white" />
            </button>
            <span className="font-black text-base tracking-tight font-sora">8liv Admin</span>
          </div>
          <span className="text-xs font-bold bg-[#C4622D]/20 border border-[#C4622D]/40 text-[#D8E6DE] px-3 py-1 rounded-full capitalize">
            {adminTab}
          </span>
        </div>
        {activeCall && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 z-50 bg-slate-950 flex flex-col">
            <div className="bg-slate-900 text-white p-6 flex justify-between items-center shadow-2xl border-b border-slate-800">
              <div className="flex items-center gap-4">
                <div className="relative flex h-4 w-4">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-rose-500 shadow-[0_0_15px_rgba(244,63,94,0.8)]"></span>
                </div>
                <h2 className="text-xl font-black tracking-wide">Live {activeCall} Session <span className="text-slate-500 font-medium">|</span> {selectedPatient?.first_name || selectedPatient?.last_name ? `${selectedPatient.first_name || ''} ${selectedPatient.last_name || ''}`.trim() : 'Member'}</h2>
              </div>
              <button onClick={() => setActiveCall(null)} className="bg-rose-600 hover:bg-rose-700 text-white font-bold py-3 px-8 rounded-xl text-sm transition-all flex items-center gap-2 shadow-lg hover:shadow-rose-600/30 active:scale-95"><PhoneOff className="w-5 h-5"/> End Session</button>
            </div>
            <div className="flex-1 w-full bg-slate-900 p-6 flex items-center justify-center">
              <div className="max-w-md w-full bg-slate-900 rounded-[2.5rem] p-10 border border-slate-800 shadow-2xl text-center space-y-6 text-white">
                <div className="w-16 h-16 bg-gradient-to-tr from-indigo-500 to-violet-600 rounded-2xl flex items-center justify-center mx-auto shadow-lg animate-pulse">
                  <Video className="w-8 h-8 text-white"/>
                </div>

                <div>
                  <h3 className="text-2xl font-black tracking-tight">Google Meet Call Ready</h3>
                  <p className="text-slate-400 text-sm font-semibold mt-2">Click the button below to join the Google Meet session for the <strong>{activeCall} View</strong>.</p>
                </div>

                <div className="bg-slate-800/50 p-4 rounded-xl text-left border border-slate-700/50">
                  <p className="text-xs font-bold text-indigo-300">⚡ Google Meet will open in a new browser tab. Please keep this dashboard window open to manage the patient's record after the meeting.</p>
                </div>

                <div className="pt-2">
                  <a
                    href={selectedPatient?.room_url || "https://meet.google.com/abc-defg-hij"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-black py-4 px-6 rounded-2xl transition-all shadow-lg hover:-translate-y-0.5 active:scale-95"
                  >
                    <Video className="w-5 h-5"/> Launch Google Meet
                  </a>
                </div>

                <div className="border-t border-slate-800 pt-6">
                  <button
                    onClick={() => setActiveCall(null)}
                    className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-3 px-6 rounded-xl text-sm transition-all"
                  >
                    Close Session Panel
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeView === 'patients' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-6 md:p-8 max-w-[1500px] mx-auto space-y-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#C4622D]">User Management</p>
                <h2 className="text-3xl font-black text-[#1A1F36]">Patients</h2>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-6 lg:min-w-[1050px]">
                <input value={managementSearch} onChange={e => handleSearchChange(e.target.value)} placeholder="Search patients..." className="sm:col-span-2 rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-[#C4622D]/20" />
                <select value={eligibilityFilter} onChange={e => { setEligibilityFilter(e.target.value); setPatientsPage(1); }} className="rounded-xl border border-[#1A1F36]/10 bg-white px-3 py-3 text-sm font-bold"><option value="all">Eligibility</option><option value="true">Eligible</option><option value="false">Not Eligible</option></select>
                <select value={membershipFilter} onChange={e => { setMembershipFilter(e.target.value); setPatientsPage(1); }} className="rounded-xl border border-[#1A1F36]/10 bg-white px-3 py-3 text-sm font-bold"><option value="all">Program Status</option><option value="active">Enrolled Program</option><option value="not selected">Not Selected</option></select>
                <select value={paymentFilter} onChange={e => { setPaymentFilter(e.target.value); setPatientsPage(1); }} className="rounded-xl border border-[#1A1F36]/10 bg-white px-3 py-3 text-sm font-bold"><option value="all">Payment</option><option value="paid">Paid</option><option value="unpaid">Unpaid</option></select>
                <select value={labFilter} onChange={e => { setLabFilter(e.target.value); setPatientsPage(1); }} className="rounded-xl border border-[#1A1F36]/10 bg-white px-3 py-3 text-sm font-bold">
                  <option value="all">Lab: All</option>
                  <option value="third_party">Home Test Requested</option>
                  <option value="pending_report">Home: Pending Report</option>
                  <option value="completed_report">Report Uploaded</option>
                  <option value="upload">Self Uploaded</option>
                  <option value="skip">Skipped</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
              {[
                { label: 'Total Patients', value: patientsCount, helper: 'Complete member roster', icon: Users, tone: 'blue' },
                { label: 'Eligible', value: eligibleCount, helper: 'Approved assessment', icon: ShieldCheck, tone: 'green' },
                { label: 'Home Lab Requests', value: homeLabOrdersCount, helper: `${homeLabPendingCount} report pending`, icon: Activity, tone: 'amber' },
                { label: 'Paid Consultation', value: paidCount, helper: 'Rs 350 received', icon: Wallet, tone: 'orange' },
                { label: 'Appointments', value: appointmentCount, helper: 'Booked slots', icon: Calendar, tone: 'blue' },
                { label: 'Progress Logged', value: progressCount, helper: 'Weight goal present', icon: TrendingUp, tone: 'red' },
              ].map(card => {
                const Icon = card.icon;
                return (
                  <div key={card.label} className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                    <div className={`mb-4 inline-flex rounded-2xl p-3 ${toneClasses[card.tone]}`}><Icon className="h-5 w-5" /></div>
                    <p className="text-xs font-black uppercase tracking-widest text-[#8896A4]">{card.label}</p>
                    <p className="mt-2 text-3xl font-black text-[#1A1F36]">{card.value}</p>
                    <p className="mt-1 text-xs font-bold text-[#40516A]">{card.helper}</p>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-col gap-3 rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)] sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-black text-[#1A1F36]">Patient Roster & Lab Operations</p>
                <p className="mt-1 text-sm font-semibold text-[#8896A4]">Export the filtered roster or download home lab collection orders to send to your partner diagnostic company.</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleExportLabOrders}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00A884] hover:bg-[#088F6F] px-5 py-3 text-xs font-black uppercase tracking-wider text-white shadow-sm transition-all hover:-translate-y-0.5 cursor-pointer"
                  title="Download CSV of patients who requested home sample collection to send to partner lab"
                >
                  <ArrowDownToLine className="h-4 w-4" />
                  Export Lab Orders ({homeLabOrdersCount})
                </button>
                <a
                  href="/api/admin/reports?format=csv"
                  download="8liv_patients_report.csv"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1A1F36] px-5 py-3 text-xs font-black uppercase tracking-wider text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-[#11162A]"
                >
                  <ArrowDownToLine className="h-4 w-4" />
                  Export Patient Roster
                </a>
              </div>
            </div>
            <div className="overflow-hidden rounded-[20px] border border-[#1A1F36]/8 bg-white shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
              <div className="grid grid-cols-[1.4fr_0.8fr_0.8fr_1fr_1fr_0.8fr_0.7fr] gap-4 border-b border-[#1A1F36]/8 bg-[#F5F0EB] px-5 py-3 text-[11px] font-black uppercase tracking-widest text-[#8896A4]">
                <span>Patient</span><span>Eligibility</span><span>Membership</span><span>Blood Test / Lab</span><span>Assigned Doctor</span><span>Payment</span><span>Action</span>
              </div>
              <div className="divide-y divide-[#1A1F36]/8">
                {filteredPatients.map(patient => {
                  const assignmentDoctor = allStaff.find(staff => staff.id === currentAssignment?.doctor_id);
                  const labWork = patient?.medical_history?.lab_work || {};
                  const labPref = labWork.preference || patient?.lab_preference || 'none';
                  const hasReport = Boolean(labWork.report_url || patient?.lab_report_url);

                  return (
                    <div
                      key={patient.id}
                      className="grid grid-cols-1 gap-3 px-5 py-4 text-sm font-bold text-[#40516A] md:grid-cols-[1.4fr_0.8fr_0.8fr_1fr_1fr_0.8fr_0.7fr] md:items-center hover:bg-slate-50/70 transition-colors cursor-pointer"
                      onClick={() => setSelectedPatient(patient)}
                    >
                      <div><p className="font-black text-[#1A1F36]">{getPatientName(patient)}</p><p className="text-xs text-[#8896A4]">{patient.phone_number || patient.patient_id}</p></div>
                      <span className={`w-fit rounded-full px-3 py-1 text-xs font-black ${patient.is_eligible ? 'bg-[#5C7A6B]/12 text-[#5C7A6B]' : 'bg-[#D96A6A]/12 text-[#B94D4D]'}`}>{patient.is_eligible ? 'Eligible' : 'Not Eligible'}</span>
                      <span>{getPatientMembership(patient)}</span>
                      <div>
                        {labPref === 'third_party' ? (
                          hasReport ? (
                            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black bg-emerald-100 text-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Report Ready
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black bg-amber-100 text-amber-900 border border-amber-300">
                              <Activity className="w-3.5 h-3.5 text-amber-700 animate-pulse" /> Home Sample Needed
                            </span>
                          )
                        ) : labPref === 'upload' ? (
                          hasReport ? (
                            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black bg-teal-50 text-teal-700 border border-teal-200">
                              <FileText className="w-3.5 h-3.5 text-teal-600" /> Self Uploaded
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400 font-semibold">Upload Pending</span>
                          )
                        ) : (
                          <span className="text-xs text-slate-400">Skipped / None</span>
                        )}
                      </div>
                      <span>{assignmentDoctor ? `${assignmentDoctor.first_name} ${assignmentDoctor.last_name}` : 'Auto Assigned'}</span>
                      <span className={patient.consultation_fee_paid ? 'text-[#5C7A6B]' : 'text-[#B7792F]'}>{patient.consultation_fee_paid ? 'Paid' : 'Pending'}</span>
                      <div onClick={(event) => event.stopPropagation()}>
                        {hasReport ? (
                          <a
                            href={labWork.report_url || patient.lab_report_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2"
                          >
                            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                            View Report
                          </a>
                        ) : (
                          <div>
                            <input
                              id={`lab-report-${patient.patient_id}`}
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                              className="peer sr-only"
                              disabled={labReportUploading}
                              onChange={(event) => void handleAdminLabReportUpload(event, patient)}
                            />
                            <label
                              htmlFor={`lab-report-${patient.patient_id}`}
                              aria-disabled={labReportUploading}
                              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#0F766E] peer-focus-visible:ring-offset-2 ${labReportUploading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-slate-800'}`}
                            >
                              {labReportUploadingPatientId === patient.patient_id ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {labReportUploadingPatientId === patient.patient_id ? 'Uploading…' : 'Upload Report'}
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[#1A1F36]/8 pt-4">
              <p className="text-xs font-semibold text-[#8896A4]">
                Showing Page {patientsPage} of {patientsTotalPages}
              </p>
              <div className="flex gap-2">
                <button
                  disabled={patientsPage === 1}
                  onClick={() => setPatientsPage(prev => Math.max(prev - 1, 1))}
                  className="rounded-xl border border-[#1A1F36]/10 px-4 py-2 text-xs font-black text-[#1A1F36] hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  disabled={patientsPage === patientsTotalPages}
                  onClick={() => setPatientsPage(prev => Math.min(prev + 1, patientsTotalPages))}
                  className="rounded-xl bg-[#1A1F36] px-4 py-2 text-xs font-black text-white hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </motion.div>
        ) : activeView === 'providers' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-6 md:p-8 max-w-[1500px] mx-auto space-y-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#C4622D]">User Management</p>
                <h2 className="text-3xl font-black text-[#1A1F36]">Providers</h2>
                <p className="mt-2 text-sm font-semibold text-[#8896A4]">Add, edit, activate, deactivate, and manage all healthcare providers from one reusable system.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input value={managementSearch} onChange={e => handleSearchChange(e.target.value)} placeholder="Search providers..." className="min-w-[260px] rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-[#C4622D]/20" />
                <select value={providerFilter} onChange={e => { setProviderFilter(e.target.value); setProvidersPage(1); }} className="rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-sm font-bold">
                  <option value="all">All Roles</option>
                  <option value="doctor">Doctor</option>
                  <option value="dietitian">Dietitian</option>
                  <option value="nutritionist">Nutritionist</option>
                  <option value="fitness_coach">Fitness Coach</option>
                </select>
                <a href="/admin/providers/new" className="rounded-xl bg-[#0D9488] px-4 py-3 text-xs font-black uppercase tracking-wider text-white inline-flex items-center gap-1.5 shadow-sm hover:bg-[#0b7a70] transition-colors">
                  <UserPlus className="h-4 w-4" /> Setup & Invite Provider
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
              {[
                { label: 'Total Providers', value: providers.length, icon: Users, tone: 'blue' },
                { label: 'Doctors', value: providers.filter(p => p.role === 'doctor').length, icon: Stethoscope, tone: 'green' },
                { label: 'Dietitians', value: providers.filter(p => p.role === 'dietitian').length, icon: Apple, tone: 'amber' },
                { label: 'Nutritionists', value: providers.filter(p => p.role === 'nutritionist').length, icon: Pill, tone: 'orange' },
                { label: 'Fitness Coaches', value: providers.filter(p => p.role === 'fitness_coach').length, icon: Dumbbell, tone: 'red' },
              ].map(card => {
                const Icon = card.icon;
                return (
                  <div key={card.label} className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                    <div className={`mb-4 inline-flex rounded-2xl p-3 ${toneClasses[card.tone]}`}><Icon className="h-5 w-5" /></div>
                    <p className="text-xs font-black uppercase tracking-widest text-[#8896A4]">{card.label}</p>
                    <p className="mt-2 text-3xl font-black text-[#1A1F36]">{card.value}</p>
                  </div>
                );
              })}
            </div>
            {providersWarning && (
              <div className="rounded-[20px] border border-[#D89A3D]/25 bg-[#D89A3D]/10 p-5 text-sm font-bold text-[#B7792F]">
                {providersWarning}
              </div>
            )}

            <div className="w-full">
              <div className="overflow-hidden rounded-[20px] border border-[#1A1F36]/8 bg-white shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                <div className="grid min-w-[1100px] grid-cols-[1.2fr_0.8fr_1fr_0.8fr_0.8fr_0.8fr_0.8fr_1.1fr] gap-4 bg-[#F5F0EB] px-5 py-3 text-[11px] font-black uppercase tracking-widest text-[#8896A4]">
                  <span>Provider</span><span>Role</span><span>Specialization</span><span>Experience</span><span>Payout</span><span>Status</span><span>Wallet</span><span>Actions</span>
                </div>
                <div className="overflow-x-auto divide-y divide-[#1A1F36]/8">
                  {providerRows.length === 0 ? (
                    <div className="p-10 text-center text-sm font-bold text-[#8896A4]">
                      <p>No providers found. Add the first provider to enable assignment and wallets.</p>
                      <a href="/admin/providers/new" className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-5 py-3 text-xs font-black uppercase tracking-wider text-white hover:bg-[#0b7a70] transition-colors">
                        <UserPlus className="h-4 w-4" /> Setup & Invite Provider
                      </a>
                    </div>
                  ) : paginatedProviderRows.map(provider => (
                    <div key={provider.provider_id} className="grid min-w-[1100px] grid-cols-[1.2fr_0.8fr_1fr_0.8fr_0.8fr_0.8fr_0.8fr_1.1fr] gap-4 px-5 py-4 text-sm font-bold text-[#40516A]">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#C4622D] to-[#D89A3D] text-sm font-black text-white">{String(provider.name || 'P').slice(0, 1)}</div>
                        <div><p className="font-black text-[#1A1F36]">{provider.name}</p><p className="text-xs text-[#8896A4]">{provider.email || provider.phone_number || provider.provider_id}</p></div>
                      </div>
                      <span className="capitalize">{String(provider.role || '').replace('_', ' ')}</span>
                      <span>{provider.specialization || 'Not set'}</span>
                      <span>{provider.years_experience || provider.yearsExperience || 0} yrs</span>
                      <span>Rs {Number(provider.payout_amount || provider.payoutAmount || 0).toLocaleString('en-IN')}</span>
                      <span className={`w-fit rounded-full px-3 py-1 text-xs font-black ${provider.status === 'inactive' ? 'bg-[#D96A6A]/12 text-[#B94D4D]' : 'bg-[#5C7A6B]/12 text-[#5C7A6B]'}`}>{provider.status || 'active'}</span>
                      <span>Included</span>
                      <span className="flex flex-wrap gap-2">
                        <button onClick={() => editProvider(provider)} className="rounded-lg border border-[#1A1F36]/10 px-2 py-1 text-[10px] font-black hover:bg-slate-100 transition-colors">Edit</button>
                        <button onClick={() => handleProviderStatus(provider, provider.status === 'inactive' ? 'active' : 'inactive')} className="rounded-lg bg-[#1A1F36] px-2 py-1 text-[10px] font-black text-white hover:bg-slate-800 transition-colors">{provider.status === 'inactive' ? 'Activate' : 'Deactivate'}</button>
                        <button onClick={() => { setManagementSearch(provider.name || ''); openAdminTab('appointments'); }} className="rounded-lg border border-[#1A1F36]/10 px-2 py-1 text-[10px] font-black hover:bg-slate-100 transition-colors">Schedule</button>
                      </span>
                    </div>
                  ))}
                </div>
                <div className="p-4 border-t border-[#1A1F36]/8">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#8896A4]">
                      Showing Page {providersPage} of {providersTotalPages}
                    </p>
                    <div className="flex gap-2">
                      <button
                        disabled={providersPage === 1}
                        onClick={() => setProvidersPage(prev => Math.max(prev - 1, 1))}
                        className="rounded-xl border border-[#1A1F36]/10 px-4 py-2 text-xs font-black text-[#1A1F36] hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Previous
                      </button>
                      <button
                        disabled={providersPage === providersTotalPages}
                        onClick={() => setProvidersPage(prev => Math.min(prev + 1, providersTotalPages))}
                        className="rounded-xl bg-[#1A1F36] px-4 py-2 text-xs font-black text-white hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Edit Provider Modal (Only displays when editing an existing provider) */}
            {selectedProvider && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
                <div className="relative w-full max-w-2xl bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto my-8">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.18em] text-[#C4622D]">Edit Provider</p>
                      <h3 className="mt-1 text-2xl font-black text-[#1A1F36]">{selectedProvider.name || selectedProvider.full_name || 'Provider Profile'}</h3>
                      <p className="text-xs font-semibold text-[#8896A4]">Update clinical profile, role, credentials, and payout settings.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => resetProviderForm()}
                      className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <form onSubmit={handleCreateProvider} className="mt-6 space-y-4">
                    <div>
                      <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Full Name *</label>
                      <input value={providerFullName} onChange={e => setProviderFullName(e.target.value)} placeholder="Full Name *" className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-[#C4622D]/20" />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Email *</label>
                        <input value={providerEmail} onChange={e => setProviderEmail(e.target.value)} placeholder="Email *" className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-[#C4622D]/20" />
                      </div>
                      <div>
                        <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">New Password (optional)</label>
                        <div className="relative flex items-center">
                          <input
                            value={providerPassword}
                            onChange={e => setProviderPassword(e.target.value)}
                            placeholder="Leave empty to keep current password"
                            type="text"
                            className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 pl-4 pr-10 py-3 text-sm font-bold outline-none font-mono text-indigo-700"
                          />
                          <button
                            type="button"
                            onClick={() => setProviderPassword(generateRandomPassword())}
                            title="Generate Strong Password"
                            className="absolute right-2.5 p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-600 transition-colors"
                          >
                            <Sparkles className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Phone Number</label>
                      <input value={providerPhone} onChange={e => setProviderPhone(e.target.value)} placeholder="Phone Number" className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-[#C4622D]/20" />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Role *</label>
                        <select value={providerRole} onChange={e => { const role = e.target.value as typeof providerRole; setProviderRole(role); setProviderSpecialization(providerSpecializationOptions[role][0]); }} className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none">
                          <option value="doctor">Doctor</option>
                          <option value="dietitian">Dietitian</option>
                          <option value="nutritionist">Nutritionist</option>
                          <option value="fitness_coach">Fitness Coach</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Specialization</label>
                        <select value={providerSpecialization} onChange={e => setProviderSpecialization(e.target.value)} className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none">
                          {providerSpecializationOptions[providerRole]?.map(option => <option key={option} value={option}>{option}</option>)}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Qualification</label>
                        <input value={providerQualification} onChange={e => setProviderQualification(e.target.value)} placeholder="Qualification" className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none" />
                      </div>
                      <div>
                        <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Years of Experience</label>
                        <input value={providerExperience} onChange={e => setProviderExperience(e.target.value)} placeholder="Years of Experience" type="number" className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none" />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Medical License / Registration Number</label>
                      <input value={providerLicense} onChange={e => setProviderLicense(e.target.value)} placeholder="Medical License / Registration Number" className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none" />
                    </div>

                    <div>
                      <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Profile Photo URL</label>
                      <input value={providerPhoto} onChange={e => setProviderPhoto(e.target.value)} placeholder="Profile Photo URL" className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none" />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Consultation Type</label>
                        <input value={providerConsultationType} onChange={e => setProviderConsultationType(e.target.value)} placeholder="Consultation Type" className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none" />
                      </div>
                      <div>
                        <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Payout Amount (₹)</label>
                        <input value={providerPayoutAmount} onChange={e => setProviderPayoutAmount(e.target.value)} placeholder="Payout Amount" type="number" className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none" />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-black text-slate-500 uppercase tracking-wider block mb-1">Account Status</label>
                      <select value={providerStatus} onChange={e => setProviderStatus(e.target.value as 'active' | 'inactive')} className="w-full rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/60 px-4 py-3 text-sm font-bold outline-none">
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>

                    <div className="flex gap-3 pt-3">
                      <button
                        type="button"
                        onClick={() => resetProviderForm()}
                        className="flex-1 rounded-xl border border-slate-200 px-5 py-3.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={providerSubmitting}
                        className="flex-1 rounded-xl bg-[#1A1F36] px-5 py-3.5 text-xs font-black uppercase tracking-wider text-white transition-all hover:bg-[#11162A] disabled:opacity-60"
                      >
                        {providerSubmitting ? 'Saving Changes...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </motion.div>
        ) : activeView === 'doctors' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-6 md:p-8 max-w-[1500px] mx-auto space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div><p className="text-xs font-black uppercase tracking-[0.18em] text-[#C4622D]">User Management</p><h2 className="text-3xl font-black text-[#1A1F36]">Doctors</h2></div>
              <input value={managementSearch} onChange={e => handleSearchChange(e.target.value)} placeholder="Search doctors..." className="w-full max-w-md rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-[#C4622D]/20" />
            </div>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {filteredDoctors.map(doc => {
                const online = doc.last_seen_at && Date.now() - new Date(doc.last_seen_at).getTime() <= 5 * 60 * 1000;
                const todays = consultationRows.filter(c => c.doctor_id === doc.doctor_id && c.booking_date === todayKey).length;
                const completed = consultationRows.filter(c => c.doctor_id === doc.doctor_id && completedStatuses.includes(String(c.status || '').toLowerCase())).length;
                return (
                  <div key={doc.doctor_id} className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                    <div className="flex items-start gap-4">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#C4622D] to-[#D89A3D] text-xl font-black text-white">{(doc.full_name || 'D').slice(0, 1)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3"><div><h3 className="text-lg font-black text-[#1A1F36]">{doc.full_name || 'Doctor'}</h3><p className="text-sm font-bold text-[#8896A4]">{doc.specialty || doc.specialization || 'Endocrinology'}</p></div><span className={`rounded-full px-3 py-1 text-xs font-black ${online ? 'bg-[#5C7A6B]/12 text-[#5C7A6B]' : 'bg-[#8896A4]/15 text-[#40516A]'}`}>{online ? 'Online' : 'Offline'}</span></div>
                        <div className="mt-4 grid grid-cols-2 gap-3 text-sm font-bold text-[#40516A] sm:grid-cols-4">
                          <div><p className="text-[10px] uppercase text-[#8896A4]">Availability</p><p>Configured</p></div>
                          <div><p className="text-[10px] uppercase text-[#8896A4]">Wallet</p><p>₹{Number(doc.balance || 0).toLocaleString('en-IN')}</p></div>
                          <div><p className="text-[10px] uppercase text-[#8896A4]">Today</p><p>{todays}</p></div>
                          <div><p className="text-[10px] uppercase text-[#8896A4]">Completed</p><p>{completed}</p></div>
                        </div>
                        <div className="mt-4 flex gap-2"><button onClick={() => { setManagementSearch(doc.full_name || ''); openAdminTab('providers'); }} className="rounded-xl border border-[#1A1F36]/10 px-4 py-2 text-xs font-black text-[#1A1F36]">Edit</button><button onClick={() => handleProviderStatus({ provider_id: doc.doctor_id }, 'inactive')} className="rounded-xl bg-[#D96A6A]/12 px-4 py-2 text-xs font-black text-[#B94D4D]">Deactivate</button></div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        ) : activeView === 'connections' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-6 md:p-8 max-w-[1500px] mx-auto space-y-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div><p className="text-xs font-black uppercase tracking-[0.18em] text-[#C4622D]">{adminTab === 'video-consultations' ? 'Video Consultations' : 'Appointments'}</p><h2 className="text-3xl font-black text-[#1A1F36]">{adminTab === 'video-consultations' ? 'Video Consultation Monitor' : 'Appointment Management'}</h2></div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:min-w-[520px]"><input value={managementSearch} onChange={e => handleSearchChange(e.target.value)} placeholder="Search doctor or patient..." className="rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-sm font-bold outline-none" /><select value={appointmentFilter} onChange={e => { setAppointmentFilter(e.target.value); setConnectionsPage(1); }} className="rounded-xl border border-[#1A1F36]/10 bg-white px-3 py-3 text-sm font-bold"><option value="all">All Statuses</option><option value="scheduled">Scheduled</option><option value="calling">Calling</option><option value="attended">Attended</option><option value="approved">Completed</option><option value="missed_by_patient">Missed</option><option value="cancelled_by_doctor">Cancelled</option></select></div>
            </div>
            <div className="overflow-hidden rounded-[20px] border border-[#1A1F36]/8 bg-white shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
              <div className="grid grid-cols-[1fr_1fr_0.7fr_0.8fr_0.8fr_0.8fr_0.7fr] gap-4 border-b border-[#1A1F36]/8 bg-[#F5F0EB] px-5 py-3 text-[11px] font-black uppercase tracking-widest text-[#8896A4]"><span>Patient</span><span>Doctor</span><span>Status</span><span>Payment</span><span>Meeting</span><span>Duration</span><span>Date</span></div>
              <div className="divide-y divide-[#1A1F36]/8">
                {filteredAppointments.map(item => (
                  <div key={item.id} className="grid grid-cols-1 gap-3 px-5 py-4 text-sm font-bold text-[#40516A] lg:grid-cols-[1fr_1fr_0.7fr_0.8fr_0.8fr_0.8fr_0.7fr] lg:items-center">
                    <span className="font-black text-[#1A1F36]">{item.patient_name}</span><span>{item.doctor_name}</span><span className="uppercase">{item.status}</span><span>Paid</span><span>Stream</span><span>{fmtDuration(item.call_started_at, item.call_ended_at)}</span><span>{item.booking_date} {item.booking_time}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[#1A1F36]/8 pt-4">
              <p className="text-xs font-semibold text-[#8896A4]">
                Showing Page {connectionsPage} of {connectionsTotalPages}
              </p>
              <div className="flex gap-2">
                <button
                  disabled={connectionsPage === 1}
                  onClick={() => setConnectionsPage(prev => Math.max(prev - 1, 1))}
                  className="rounded-xl border border-[#1A1F36]/10 px-4 py-2 text-xs font-black text-[#1A1F36] hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  disabled={connectionsPage === connectionsTotalPages}
                  onClick={() => setConnectionsPage(prev => Math.min(prev + 1, connectionsTotalPages))}
                  className="rounded-xl bg-[#1A1F36] px-4 py-2 text-xs font-black text-white hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </motion.div>
        ) : activeView === 'payments' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-6 md:p-8 max-w-[1500px] mx-auto space-y-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#C4622D]">Platform Income</p>
                <h2 className="text-3xl font-black text-[#1A1F36]">Payments</h2>
                <p className="mt-2 text-sm font-semibold text-[#8896A4]">Manage all money received by 8liv from consultation fees, memberships, refunds, and Razorpay transactions.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input value={managementSearch} onChange={e => handleSearchChange(e.target.value)} placeholder="Search payment, patient, Razorpay ID..." className="min-w-[280px] rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-[#C4622D]/20" />
                <a href="/api/admin/reports?format=csv&type=payments" className="inline-flex items-center gap-2 rounded-xl bg-[#1A1F36] px-5 py-3 text-xs font-black uppercase tracking-wider text-white transition-all hover:bg-[#11162A]">
                  <ArrowDownToLine className="h-4 w-4" /> Export CSV
                </a>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {[
                { label: 'Total Revenue', value: `Rs ${Number(totalRevenue ?? 0).toLocaleString('en-IN')}`, icon: Wallet, tone: 'blue' },
                { label: "Today's Revenue", value: `Rs ${Number(todayRevenue ?? 0).toLocaleString('en-IN')}`, icon: TrendingUp, tone: 'green' },
                { label: 'Monthly Revenue', value: `Rs ${Number(monthlyRevenue ?? 0).toLocaleString('en-IN')}`, icon: Calendar, tone: 'orange' },
                { label: 'Successful Payments', value: successfulPaymentsCount, icon: CheckCircle2, tone: 'green' },
                { label: 'Pending Payments', value: pendingPaymentsCount, icon: Clock, tone: 'amber' },
                { label: 'Failed Payments', value: failedPaymentsCount, icon: XCircle, tone: 'red' },
                { label: 'Refunds', value: refundsCount, icon: RefreshCw, tone: 'red' },
                { label: 'Consultation Revenue', value: `Rs ${Number(consultationRevenue ?? 0).toLocaleString('en-IN')}`, icon: Stethoscope, tone: 'blue' },
                { label: 'Membership Revenue', value: `Rs ${Number(membershipRevenue ?? 0).toLocaleString('en-IN')}`, icon: BadgeCheck, tone: 'orange' },
              ].map(card => {
                const Icon = card.icon;
                return (
                  <div key={card.label} className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                    <div className={`mb-4 inline-flex rounded-2xl p-3 ${toneClasses[card.tone]}`}><Icon className="h-5 w-5" /></div>
                    <p className="text-xs font-black uppercase tracking-widest text-[#8896A4]">{card.label}</p>
                    <p className="mt-2 text-2xl font-black text-[#1A1F36]">{card.value}</p>
                  </div>
                );
              })}
            </div>
            <div className="rounded-[20px] border border-[#1A1F36]/8 bg-white shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
              <div className="flex flex-col gap-4 border-b border-[#1A1F36]/8 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap gap-2">
                  {[
                    ['all', 'All Transactions'],
                    ['consultation', 'Consultation Payments'],
                    ['membership', 'Membership Payments'],
                    ['refunds', 'Refunds'],
                    ['failed', 'Failed Payments'],
                  ].map(([id, label]) => (
                    <button key={id} onClick={() => { setPaymentTab(id); setPaymentsPage(1); }} className={`rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition-all ${paymentTab === id ? 'bg-[#1A1F36] text-white' : 'bg-[#F5F0EB] text-[#40516A] hover:text-[#C4622D]'}`}>{label}</button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[1180px]">
                  <div className="grid grid-cols-[1fr_1.2fr_0.9fr_0.7fr_1fr_0.8fr_0.7fr_0.9fr_1.2fr] gap-4 bg-[#F5F0EB] px-5 py-3 text-[11px] font-black uppercase tracking-widest text-[#8896A4]">
                    <span>Payment ID</span><span>Patient Name</span><span>Payment Type</span><span>Amount</span><span>Razorpay Payment ID</span><span>Method</span><span>Status</span><span>Date</span><span>Receipt</span>
                  </div>
                  <div className="divide-y divide-[#1A1F36]/8">
                    {paymentRows.length === 0 ? (
                      <div className="p-10 text-center text-sm font-bold text-[#8896A4]">
                        <p>No payment transactions match this view.</p>
                        <button onClick={() => { setPaymentTab('all'); setManagementSearch(''); }} className="mt-4 rounded-xl bg-[#1A1F36] px-5 py-3 text-xs font-black uppercase tracking-wider text-white">Clear Filters</button>
                      </div>
                    ) : paymentRows.map(payment => {
                      const patient = assessments.find(item => item.patient_id === payment.patient_id || item.id === payment.patient_id);
                      const rawName = payment.patient_name;
                      const isUuidName = rawName && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawName);
                      const displayName = (!isUuidName && rawName)
                        ? rawName
                        : (patient ? getPatientName(patient) : (payment.patient_display_id || payment.patient_email || (payment.patient_id ? `Patient (${String(payment.patient_id).slice(0, 8)})` : 'Patient')));
                      const subtitle = payment.patient_email || patient?.email || (payment.patient_display_id ? `#${payment.patient_display_id}` : '');

                      return (
                        <div key={payment.id || payment.transaction_id} className="grid grid-cols-[1fr_1.2fr_0.9fr_0.7fr_1fr_0.8fr_0.7fr_0.9fr_1.2fr] gap-4 px-5 py-4 text-sm font-bold text-[#40516A] items-center">
                          <span className="font-mono text-xs truncate" title={payment.id || payment.transaction_id}>{payment.id || payment.transaction_id || 'N/A'}</span>
                          <div className="min-w-0">
                            <button
                              onClick={() => openPatientFromPayment(payment.patient_id)}
                              className="text-left font-black text-[#1A1F36] hover:text-[#0D9488] transition-colors truncate block max-w-full cursor-pointer"
                              title={displayName}
                            >
                              {displayName}
                            </button>
                            {subtitle && subtitle !== displayName && (
                              <p className="text-[11px] font-medium text-[#8896A4] truncate">{subtitle}</p>
                            )}
                          </div>
                          <span className="capitalize">{payment.payment_type || 'payment'}</span>
                          <span>Rs {Number(payment.amount || 0).toLocaleString('en-IN')}</span>
                          <span className="font-mono text-xs truncate" title={payment.transaction_id || payment.metadata?.razorpay_payment_id}>{payment.transaction_id || payment.metadata?.razorpay_payment_id || 'N/A'}</span>
                          <span>{payment.payment_method || payment.metadata?.method || 'Razorpay'}</span>
                          <span className={`w-fit rounded-full px-3 py-1 text-xs font-black ${['success', 'paid', 'captured', 'completed'].includes(String(payment.status || '').toLowerCase()) ? 'bg-[#5C7A6B]/12 text-[#5C7A6B]' : ['failed', 'cancelled'].includes(String(payment.status || '').toLowerCase()) ? 'bg-[#D96A6A]/12 text-[#B94D4D]' : 'bg-[#D89A3D]/12 text-[#B7792F]'}`}>{payment.status || 'pending'}</span>
                          <span>{payment.created_at ? new Date(payment.created_at).toLocaleDateString('en-IN') : 'N/A'}</span>
                          <span className="flex flex-wrap gap-2">
                            <button onClick={() => viewPaymentReceipt(payment)} className="rounded-lg border border-[#1A1F36]/10 px-2 py-1 text-[10px] font-black cursor-pointer hover:bg-slate-50">View</button>
                            <button onClick={() => downloadPaymentReceipt(payment)} className="rounded-lg border border-[#1A1F36]/10 px-2 py-1 text-[10px] font-black cursor-pointer hover:bg-slate-50">Download</button>
                            <button onClick={() => refundPayment(payment)} className="rounded-lg bg-[#D96A6A]/12 px-2 py-1 text-[10px] font-black text-[#B94D4D] cursor-pointer hover:bg-red-100">Refund</button>
                            <button onClick={() => openPatientFromPayment(payment.patient_id)} className="rounded-lg bg-[#1A1F36]/8 px-2 py-1 text-[10px] font-black cursor-pointer hover:bg-[#1A1F36]/15">Patient</button>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[#1A1F36]/8 pt-4">
              <p className="text-xs font-semibold text-[#8896A4]">
                Showing Page {paymentsPage} of {paymentsTotalPages}
              </p>
              <div className="flex gap-2">
                <button
                  disabled={paymentsPage === 1}
                  onClick={() => setPaymentsPage(prev => Math.max(prev - 1, 1))}
                  className="rounded-xl border border-[#1A1F36]/10 px-4 py-2 text-xs font-black text-[#1A1F36] hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  disabled={paymentsPage === paymentsTotalPages}
                  onClick={() => setPaymentsPage(prev => Math.min(prev + 1, paymentsTotalPages))}
                  className="rounded-xl bg-[#1A1F36] px-4 py-2 text-xs font-black text-white hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </motion.div>
        ) : activeView === 'provider-wallets' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-6 md:p-8 max-w-[1500px] mx-auto space-y-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#C4622D]">Provider Settlements</p>
                <h2 className="text-3xl font-black text-[#1A1F36]">Provider Wallets</h2>
                <p className="mt-2 text-sm font-semibold text-[#8896A4]">Manage money owed to doctors, dietitians, nutritionists, and fitness coaches.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input value={managementSearch} onChange={e => handleSearchChange(e.target.value)} placeholder="Search provider..." className="min-w-[240px] rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-sm font-bold outline-none" />
                <select value={providerFilter} onChange={e => { setProviderFilter(e.target.value); setProvidersPage(1); setPayoutsPage(1); setAuditPage(1); }} className="rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-sm font-bold">
                  <option value="all">All Providers</option><option value="doctor">Doctor</option><option value="dietitian">Dietitian</option><option value="nutritionist">Nutritionist</option><option value="fitness_coach">Fitness Coach</option><option value="pending">Pending</option><option value="paid">Paid</option><option value="failed">Failed</option>
                </select>
                <a href="/api/admin/reports?format=csv&type=payouts" className="inline-flex items-center gap-2 rounded-xl bg-[#1A1F36] px-5 py-3 text-xs font-black uppercase tracking-wider text-white"><ArrowDownToLine className="h-4 w-4" /> Export Payout Report</a>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6">
              {[
                { label: 'Total Provider Earnings', value: `Rs ${Number(totalProviderEarnings ?? 0).toLocaleString('en-IN')}`, icon: DollarSign, tone: 'blue' },
                { label: 'Pending Payouts', value: `Rs ${Number(pendingPayouts ?? 0).toLocaleString('en-IN')}`, icon: Clock, tone: 'amber' },
                { label: 'Processed Payouts', value: `Rs ${Number(processedPayouts ?? 0).toLocaleString('en-IN')}`, icon: CheckCircle2, tone: 'green' },
                { label: 'Wallet Balance', value: `Rs ${Number(walletBalance ?? 0).toLocaleString('en-IN')}`, icon: Wallet, tone: 'orange' },
                { label: 'Awaiting Settlement', value: providersAwaitingSettlement, icon: Users, tone: 'amber' },
                { label: 'Failed Payouts', value: failedPayouts, icon: XCircle, tone: 'red' },
              ].map(card => {
                const Icon = card.icon;
                return <div key={card.label} className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]"><div className={`mb-4 inline-flex rounded-2xl p-3 ${toneClasses[card.tone]}`}><Icon className="h-5 w-5" /></div><p className="text-xs font-black uppercase tracking-widest text-[#8896A4]">{card.label}</p><p className="mt-2 text-2xl font-black text-[#1A1F36]">{card.value}</p></div>;
              })}
            </div>
            <div className="flex gap-2 border-b border-[#1A1F36]/8 pb-2">
              {[
                { id: 'overview', label: 'Overview' },
                { id: 'payouts', label: 'Payout Requests' },
                { id: 'audit', label: 'Audit Log' }
              ].map(subTab => (
                <button
                  key={subTab.id}
                  onClick={() => setWalletSubTab(subTab.id as any)}
                  className={`px-4 py-2 text-sm font-black transition-all rounded-xl ${
                    walletSubTab === subTab.id
                      ? 'bg-[#1A1F36] text-white'
                      : 'text-[#8896A4] hover:bg-[#1A1F36]/5'
                  }`}
                >
                  {subTab.label}
                </button>
              ))}
            </div>

            {walletSubTab === 'overview' && (
              <div className="overflow-hidden rounded-[20px] border border-[#1A1F36]/8 bg-white shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                <div className="grid min-w-[1200px] grid-cols-[1.1fr_0.7fr_1fr_0.8fr_0.8fr_0.8fr_0.8fr_0.9fr_0.9fr_1.3fr] gap-4 bg-[#F5F0EB] px-5 py-3 text-[11px] font-black uppercase tracking-widest text-[#8896A4]">
                  <span>Provider Name</span><span>Role</span><span>Specialization</span><span>Completed</span><span>Wallet</span><span>Pending</span><span>Paid</span><span>Last Payout</span><span>Status</span><span>Actions</span>
                </div>
                <div className="overflow-x-auto divide-y divide-[#1A1F36]/8">
                  {paginatedProviderRows.length === 0 ? <div className="p-10 text-center text-sm font-bold text-[#8896A4]"><p>No provider wallets match this filter.</p><button onClick={() => { setProviderFilter('all'); setManagementSearch(''); }} className="mt-4 rounded-xl bg-[#1A1F36] px-5 py-3 text-xs font-black uppercase tracking-wider text-white">Clear Filters</button></div> : paginatedProviderRows.map(provider => {
                    const providerTx = transactions.filter(tx => (tx.provider_id || tx.doctor_id) === provider.provider_id);
                    const pendingAmount = providerTx.filter(tx => String(tx.status || 'PENDING').toUpperCase() === 'PENDING').reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
                    const paidAmount = providerTx.filter(tx => ['PROCESSED', 'PAID', 'CREDITED', 'SUCCESS'].includes(String(tx.status || '').toUpperCase()) && tx.transaction_type === 'PAYOUT').reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
                    const lastPayout = providerTx.filter(tx => tx.created_at && tx.transaction_type === 'PAYOUT').sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
                    const completed = consultationRows.filter(c => (c.doctor_id || c.staff_id) === provider.provider_id && completedStatuses.includes(String(c.status || '').toLowerCase())).length;
                    
                    // Find any pending payout across all schemas for this provider
                    const PENDING_STATUSES = ['PENDING', 'INITIATED', 'REQUESTED', 'APPROVED'];
                    const activePayout = providerPayouts.find(p =>
                      (p.provider_id === provider.provider_id || p.provider_profile_id === provider.provider_id || p.provider_profile_id === provider.provider_profile_id) &&
                      PENDING_STATUSES.includes(String(p.payout_status || '').toUpperCase())
                    );

                    return (
                      <div key={provider.provider_id} className="grid min-w-[1200px] grid-cols-[1.1fr_0.7fr_1fr_0.8fr_0.8fr_0.8fr_0.8fr_0.9fr_0.9fr_1.3fr] gap-4 px-5 py-4 text-sm font-bold text-[#40516A] hover:bg-gray-50 transition-colors">
                        <span className="font-black text-[#1A1F36]">{provider.name}</span><span className="capitalize">{String(provider.role || '').replace('_', ' ')}</span><span>{provider.specialization}</span><span>{completed}</span><span>Rs {Number(provider.balance || 0).toLocaleString('en-IN')}</span><span>Rs {Number(provider.pending_balance || 0).toLocaleString('en-IN')}</span><span>Rs {Number(provider.total_paid || 0).toLocaleString('en-IN')}</span><span>{lastPayout?.created_at ? new Date(lastPayout.created_at).toLocaleDateString('en-IN') : 'N/A'}</span><span className={provider.pending_balance > 0 ? 'text-[#B7792F]' : 'text-[#5C7A6B]'}>{provider.pending_balance > 0 ? 'Pending' : 'Settled'}</span>
                        <span className="flex flex-wrap gap-2">
                          <button onClick={() => { setManagementSearch(provider.name || ''); setProviderFilter('all'); }} className="rounded-lg border border-[#1A1F36]/10 px-2 py-1 text-[10px] font-black hover:bg-slate-50 transition-colors">View</button>
                          <button onClick={() => { setAdjustingProvider(provider); setAdjustAmount(''); setAdjustReason(''); setShowAdjustModal(true); }} className="rounded-lg bg-[#C4622D]/12 px-2 py-1 text-[10px] font-black text-[#C4622D] hover:bg-[#C4622D]/20 transition-colors">Adjust</button>
                          {activePayout ? (
                            <>
                              <button
                                onClick={() => handleMarkAsPaid(activePayout.id, provider.name, activePayout.payout_amount)}
                                className="rounded-lg bg-[#5C7A6B] px-2 py-1 text-[10px] font-black text-white hover:bg-[#486355] transition-colors cursor-pointer"
                                title="Mark as manually paid (bank transfer / UPI)"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleProcessRazorpayPayout(activePayout.id, provider.name, activePayout.payout_amount)}
                                className="rounded-lg bg-[#1A1F36] px-2 py-1 text-[10px] font-black text-white hover:bg-slate-800 transition-colors cursor-pointer"
                                title="Send via RazorpayX automated transfer"
                              >
                                RazorpayX
                              </button>
                              <button
                                onClick={() => handleRejectPayout(activePayout.id, provider.name, activePayout.payout_amount)}
                                className="rounded-lg bg-[#D96A6A]/15 text-[#B94D4D] border border-[#D96A6A]/30 px-2 py-1 text-[10px] font-black hover:bg-[#D96A6A]/25 transition-colors cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          ) : (
                            <button disabled className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-black text-slate-400 cursor-not-allowed">Approve</button>
                          )}
                          <button onClick={() => { setManagementSearch(provider.name || ''); alert(`${provider.name} has ${providerTx.length} wallet transaction(s).`); }} className="rounded-lg border border-[#1A1F36]/10 px-2 py-1 text-[10px] font-black hover:bg-slate-50 transition-colors">History</button>
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="p-4 border-t border-[#1A1F36]/8">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#8896A4]">
                      Showing Page {providersPage} of {providersTotalPages}
                    </p>
                    <div className="flex gap-2">
                      <button
                        disabled={providersPage === 1}
                        onClick={() => setProvidersPage(prev => Math.max(prev - 1, 1))}
                        className="rounded-xl border border-[#1A1F36]/10 px-4 py-2 text-xs font-black text-[#1A1F36] hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Previous
                      </button>
                      <button
                        disabled={providersPage === providersTotalPages}
                        onClick={() => setProvidersPage(prev => Math.min(prev + 1, providersTotalPages))}
                        className="rounded-xl bg-[#1A1F36] px-4 py-2 text-xs font-black text-white hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {walletSubTab === 'payouts' && (
              <div className="overflow-hidden rounded-[20px] border border-[#1A1F36]/8 bg-white shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                <div className="grid min-w-[1000px] grid-cols-[1.2fr_0.8fr_1fr_1fr_1.2fr_1.2fr] gap-4 bg-[#F5F0EB] px-5 py-3 text-[11px] font-black uppercase tracking-widest text-[#8896A4]">
                  <span>Provider Name</span><span>Role</span><span>Date Requested</span><span>Amount</span><span>Status</span><span>Actions</span>
                </div>
                <div className="overflow-x-auto divide-y divide-[#1A1F36]/8">
                  {(() => {
                    const displayPayouts = (providerPayouts || []).filter(payout => {
                      const role = String(payout.role || '').toLowerCase();
                      const status = String(payout.payout_status || '').toUpperCase();
                      const matchesFilter =
                        providerFilter === 'all' ||
                        providerFilter === role ||
                        (providerFilter === 'pending' && ['PENDING', 'PROCESSING', 'INITIATED', 'REQUESTED', 'APPROVED'].includes(status)) ||
                        (providerFilter === 'paid' && status === 'COMPLETED') ||
                        (providerFilter === 'failed' && status === 'FAILED');
                      const text = `${payout.provider_name || ''} ${role} ${status}`.toLowerCase();
                      return matchesFilter && (!normalizedSearch || text.includes(normalizedSearch));
                    });

                    if (displayPayouts.length === 0) {
                      return (
                        <div className="p-10 text-center text-sm font-bold text-[#8896A4]">
                          <p>No payout requests found.</p>
                        </div>
                      );
                    }

                    return displayPayouts.map(payout => {
                      const providerProfile = providers.find(p => p.provider_id === payout.provider_id || p.provider_id === payout.provider_profile_id) || doctors.find(d => d.doctor_id === payout.provider_id || d.id === payout.provider_id || d.user_id === payout.provider_id || d.provider_profile_id === payout.provider_profile_id) || allStaff.find(s => s.id === payout.provider_id);
                      const providerName = payout.provider_name || (providerProfile ? (providerProfile.full_name || providerProfile.name || `${providerProfile.first_name || ''} ${providerProfile.last_name || ''}`.trim() || providerProfile.email) : 'Provider');
                      const role = payout.role || providerProfile?.role || 'provider';
                      const status = String(payout.payout_status || 'PENDING').toUpperCase();

                      const statusColors: Record<string, string> = {
                        PENDING: 'bg-[#D89A3D]/12 text-[#B7792F]',
                        PROCESSING: 'bg-[#1A1F36]/8 text-[#1A1F36] animate-pulse',
                        COMPLETED: 'bg-[#5C7A6B]/12 text-[#5C7A6B]',
                        FAILED: 'bg-[#D96A6A]/12 text-[#B94D4D]'
                      };

                      return (
                        <div key={payout.id} className="grid min-w-[1000px] grid-cols-[1.2fr_0.8fr_1fr_1fr_1.2fr_1.2fr] gap-4 px-5 py-4 text-sm font-bold text-[#40516A] hover:bg-gray-50 transition-colors">
                          <span className="font-black text-[#1A1F36]">{providerName}</span>
                          <span className="capitalize">{String(role).replace('_', ' ')}</span>
                          <span>{payout.initiated_at ? new Date(payout.initiated_at).toLocaleString('en-IN') : 'N/A'}</span>
                          <span className="font-black text-[#1A1F36]">Rs {Number(payout.payout_amount ?? 0).toLocaleString('en-IN')}</span>
                          <div>
                            <span className={`inline-block rounded-full px-3 py-1 text-xs font-black ${statusColors[status] || statusColors.PENDING}`}>
                              {status}
                            </span>
                            {status === 'FAILED' && payout.failure_reason && (
                              <p className="mt-1 text-xs text-[#B94D4D] font-medium max-w-xs">{payout.failure_reason}</p>
                            )}
                          </div>
                          <span className="flex flex-wrap gap-2">
                            {status === 'PENDING' && (
                              <>
                                <button
                                  onClick={() => handleProcessRazorpayPayout(payout.id, providerName, payout.payout_amount)}
                                  className="rounded-lg bg-[#1A1F36] px-3 py-1 text-[10px] font-black text-white hover:bg-slate-800 transition-colors cursor-pointer"
                                  title="Approve & Send via RazorpayX"
                                >
                                  RazorpayX
                                </button>
                                <button
                                  onClick={() => handleMarkAsPaid(payout.id, providerName, payout.payout_amount)}
                                  className="rounded-lg bg-[#5C7A6B] px-3 py-1 text-[10px] font-black text-white hover:bg-[#486355] transition-colors cursor-pointer"
                                  title="Mark as Manually Paid (Bank/UPI)"
                                >
                                  Mark Paid
                                </button>
                                <button
                                  onClick={() => handleRejectPayout(payout.id, providerName, payout.payout_amount)}
                                  className="rounded-lg bg-[#D96A6A]/15 text-[#B94D4D] border border-[#D96A6A]/30 px-3 py-1 text-[10px] font-black hover:bg-[#D96A6A]/25 transition-colors cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {status === 'FAILED' && (
                              <>
                                <button
                                  onClick={() => handleProcessRazorpayPayout(payout.id, providerName, payout.payout_amount)}
                                  className="rounded-lg bg-[#D96A6A] px-3 py-1 text-[10px] font-black text-white hover:bg-[#B94D4D] transition-colors cursor-pointer"
                                >
                                  Retry
                                </button>
                                <button
                                  onClick={() => handleMarkAsPaid(payout.id, providerName, payout.payout_amount)}
                                  className="rounded-lg bg-[#5C7A6B] px-3 py-1 text-[10px] font-black text-white hover:bg-[#486355] transition-colors cursor-pointer"
                                >
                                  Mark Paid
                                </button>
                              </>
                            )}
                            {status === 'PROCESSING' && (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-[#8896A4] italic font-semibold">Processing...</span>
                                <button
                                  onClick={() => handleMarkAsPaid(payout.id, providerName, payout.payout_amount)}
                                  className="rounded-lg bg-[#5C7A6B] px-2 py-0.5 text-[9px] font-black text-white hover:bg-[#486355] transition-colors cursor-pointer"
                                >
                                  Force Complete
                                </button>
                              </div>
                            )}
                            {status === 'COMPLETED' && (
                              <span className="text-xs text-[#5C7A6B] font-black">✓ Completed</span>
                            )}
                          </span>
                        </div>
                      );
                    });
                  })()}
                </div>
                <div className="p-4 border-t border-[#1A1F36]/8">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#8896A4]">
                      Showing Page {payoutsPage} of {payoutsTotalPages}
                    </p>
                    <div className="flex gap-2">
                      <button
                        disabled={payoutsPage === 1}
                        onClick={() => setPayoutsPage(prev => Math.max(prev - 1, 1))}
                        className="rounded-xl border border-[#1A1F36]/10 px-4 py-2 text-xs font-black text-[#1A1F36] hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Previous
                      </button>
                      <button
                        disabled={payoutsPage === payoutsTotalPages}
                        onClick={() => setPayoutsPage(prev => Math.min(prev + 1, payoutsTotalPages))}
                        className="rounded-xl bg-[#1A1F36] px-4 py-2 text-xs font-black text-white hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {walletSubTab === 'audit' && (
              <div className="overflow-hidden rounded-[20px] border border-[#1A1F36]/8 bg-white shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                <div className="grid min-w-[1200px] grid-cols-[1.2fr_1fr_1.5fr_1fr_1.5fr_1fr_1.5fr] gap-4 bg-[#F5F0EB] px-5 py-3 text-[11px] font-black uppercase tracking-widest text-[#8896A4]">
                  <span>Date & Time</span><span>Provider</span><span>Event</span><span>Amount</span><span>Balances (Old → New)</span><span>Initiator</span><span>Details</span>
                </div>
                <div className="overflow-x-auto divide-y divide-[#1A1F36]/8">
                  {auditLogs.length === 0 ? (
                    <div className="p-10 text-center text-sm font-bold text-[#8896A4]">
                      <p>No audit logs found.</p>
                    </div>
                  ) : (
                    auditLogs.map(log => {
                      const providerProfile = providers.find(p => p.provider_id === log.provider_id) || doctors.find(d => d.doctor_id === log.provider_id) || allStaff.find(s => s.id === log.provider_id);
                      const providerName = providerProfile ? (providerProfile.full_name || providerProfile.name || `${providerProfile.first_name || ''} ${providerProfile.last_name || ''}`.trim() || providerProfile.email) : 'Unknown Provider';
                      
                      const initiatorProfile = doctors.find(d => d.doctor_id === log.initiated_by) || allStaff.find(s => s.id === log.initiated_by) || providers.find(p => p.provider_id === log.initiated_by);
                      const initiatorName = initiatorProfile ? (initiatorProfile.full_name || initiatorProfile.name || `${initiatorProfile.first_name || ''} ${initiatorProfile.last_name || ''}`.trim()) : (log.initiated_by ? 'Admin' : 'System');

                      return (
                        <div key={log.id} className="grid min-w-[1200px] grid-cols-[1.2fr_1fr_1.5fr_1fr_1.5fr_1fr_1.5fr] gap-4 px-5 py-4 text-xs font-bold text-[#40516A] hover:bg-gray-50 transition-colors">
                          <span>{log.created_at ? new Date(log.created_at).toLocaleString('en-IN') : 'N/A'}</span>
                          <span className="font-bold text-[#1A1F36]">{providerName}</span>
                          <span className="font-black text-xs text-[#C4622D]">{log.event_type}</span>
                          <span className={log.amount < 0 ? 'text-[#B94D4D]' : log.amount > 0 ? 'text-[#5C7A6B]' : ''}>
                            {log.amount !== null ? `Rs ${Number(log.amount ?? 0).toLocaleString('en-IN')}` : '—'}
                          </span>
                          <span>
                            {log.old_balance !== null && log.new_balance !== null 
                              ? `Rs ${Number(log.old_balance ?? 0).toLocaleString('en-IN')} → Rs ${Number(log.new_balance ?? 0).toLocaleString('en-IN')}`
                              : '—'}
                          </span>
                          <span>{initiatorName}</span>
                          <span className="font-mono text-[10px] text-[#8896A4] truncate" title={JSON.stringify(log.details)}>
                            {JSON.stringify(log.details)}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
                <div className="p-4 border-t border-[#1A1F36]/8">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#8896A4]">
                      Showing Page {auditPage} of {auditTotalPages}
                    </p>
                    <div className="flex gap-2">
                      <button
                        disabled={auditPage === 1}
                        onClick={() => setAuditPage(prev => Math.max(prev - 1, 1))}
                        className="rounded-xl border border-[#1A1F36]/10 px-4 py-2 text-xs font-black text-[#1A1F36] hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Previous
                      </button>
                      <button
                        disabled={auditPage === auditTotalPages}
                        onClick={() => setAuditPage(prev => Math.min(prev + 1, auditTotalPages))}
                        className="rounded-xl bg-[#1A1F36] px-4 py-2 text-xs font-black text-white hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {showAdjustModal && adjustingProvider && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  onClick={() => setShowAdjustModal(false)}
                  className="absolute inset-0 bg-[#1A1F36]/60 backdrop-blur-sm"
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="relative w-full max-w-md overflow-hidden rounded-[28px] border border-[#1A1F36]/8 bg-white p-6 shadow-[0_24px_48px_rgba(26,31,54,0.16)]"
                >
                  <h3 className="text-xl font-black text-[#1A1F36] mb-2">Adjust Wallet Account</h3>
                  <p className="text-sm font-semibold text-[#8896A4] mb-6">
                    Modify wallet balance for <span className="text-[#1A1F36] font-bold">{adjustingProvider.name}</span>.
                  </p>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-black uppercase tracking-wider text-[#8896A4] mb-2">
                        Adjustment Amount (Rs)
                      </label>
                      <input
                        type="number"
                        value={adjustAmount}
                        onChange={(e) => setAdjustAmount(e.target.value)}
                        placeholder="e.g. 500 or -500"
                        className="w-full rounded-xl border border-[#1A1F36]/10 px-4 py-3 text-sm font-bold outline-none focus:border-[#C4622D]"
                      />
                      <p className="mt-1.5 text-xs text-[#8896A4]">
                        Use positive numbers to credit, negative to debit.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-black uppercase tracking-wider text-[#8896A4] mb-2">
                        Reason / Notes
                      </label>
                      <textarea
                        value={adjustReason}
                        onChange={(e) => setAdjustReason(e.target.value)}
                        placeholder="Describe why this adjustment is being made..."
                        className="w-full h-24 rounded-xl border border-[#1A1F36]/10 px-4 py-3 text-sm font-bold outline-none focus:border-[#C4622D] resize-none"
                      />
                    </div>
                  </div>

                  <div className="mt-6 flex justify-end gap-3">
                    <button
                      onClick={() => setShowAdjustModal(false)}
                      className="rounded-xl border border-[#1A1F36]/10 px-4 py-2.5 text-xs font-black uppercase tracking-wider hover:bg-slate-50 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      disabled={adjustSubmitting}
                      onClick={handleAdjustWallet}
                      className="rounded-xl bg-[#C4622D] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-[#A84E1F] transition-colors disabled:opacity-50"
                    >
                      {adjustSubmitting ? 'Submitting...' : 'Submit Adjustment'}
                    </button>
                  </div>
                </motion.div>
              </div>
            )}

            {approvingPayout && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  onClick={() => setApprovingPayout(null)}
                  className="absolute inset-0 bg-[#1A1F36]/60 backdrop-blur-sm"
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="relative w-full max-w-lg overflow-hidden rounded-[28px] border border-[#1A1F36]/8 bg-white p-6 shadow-[0_24px_48px_rgba(26,31,54,0.16)] max-h-[90vh] overflow-y-auto"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-[#1A1F36]/8 pb-4 mb-4">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#5C7A6B] bg-[#5C7A6B]/10 px-2.5 py-1 rounded-full">
                        Manual Payout Settlement
                      </span>
                      <h3 className="text-xl font-black text-[#1A1F36] mt-2">Approve & Pay Provider</h3>
                      <p className="text-xs font-semibold text-[#8896A4]">
                        Transfer to <span className="font-bold text-[#1A1F36]">{approvingPayout.providerName}</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#8896A4] block">Amount Due</span>
                      <p className="text-2xl font-black text-[#1A1F36]">
                        ₹{Number(approvingPayout.amount || 0).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {/* Provider Account / Scanner Details */}
                  <div className="rounded-2xl bg-[#F5F0EB] p-4 mb-5 border border-[#1A1F36]/5">
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#1A1F36] mb-3 flex items-center gap-2">
                      <span>💳</span> Doctor / Provider Account Details
                    </h4>

                    {/* Mode 1: UPI / VPA */}
                    {approvingPayout.payout_account?.upi_id || approvingPayout.payout_account?.vpa ? (
                      <div className="space-y-3">
                        <div className="flex flex-col items-center justify-center p-4 bg-white rounded-xl border border-[#1A1F36]/8 shadow-sm text-center">
                          <span className="text-[11px] font-bold text-[#5C7A6B] uppercase tracking-wider mb-2">
                            📱 Scan QR with any UPI App to Pay
                          </span>
                          <img
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                              `upi://pay?pa=${approvingPayout.payout_account.upi_id || approvingPayout.payout_account.vpa}&pn=${encodeURIComponent(approvingPayout.payout_account.beneficiary_name || approvingPayout.providerName)}&am=${approvingPayout.amount}&cu=INR&tn=8liv Settlement`
                            )}`}
                            alt="UPI QR Scanner"
                            className="w-44 h-44 rounded-xl border-2 border-[#1A1F36]/10 p-1.5 bg-white shadow-sm"
                          />
                          <span className="text-[10px] text-[#8896A4] mt-2 font-bold">Google Pay • PhonePe • Paytm • BHIM</span>
                        </div>

                        <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-[#1A1F36]/8">
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-[#8896A4] block">UPI ID / VPA</span>
                            <span className="text-sm font-black text-[#1A1F36] select-all font-mono">
                              {approvingPayout.payout_account.upi_id || approvingPayout.payout_account.vpa}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyPayout(approvingPayout.payout_account.upi_id || approvingPayout.payout_account.vpa, 'upi')}
                            className="px-3 py-1.5 rounded-lg bg-[#1A1F36]/5 hover:bg-[#1A1F36]/10 text-xs font-black text-[#1A1F36] transition-colors"
                          >
                            {copiedPayoutField === 'upi' ? '✓ Copied' : 'Copy UPI'}
                          </button>
                        </div>

                        {approvingPayout.payout_account.beneficiary_name && (
                          <div className="bg-white p-3 rounded-xl border border-[#1A1F36]/8">
                            <span className="text-[10px] font-black uppercase tracking-wider text-[#8896A4] block">Beneficiary Name</span>
                            <span className="text-sm font-bold text-[#1A1F36]">{approvingPayout.payout_account.beneficiary_name}</span>
                          </div>
                        )}
                      </div>
                    ) : approvingPayout.payout_account?.account_number ? (
                      /* Mode 2: Bank Account Transfer */
                      <div className="space-y-3">
                        <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-[#1A1F36]/8">
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-[#8896A4] block">Account Number</span>
                            <span className="text-sm font-black text-[#1A1F36] font-mono select-all tracking-wider">
                              {approvingPayout.payout_account.account_number}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyPayout(approvingPayout.payout_account.account_number, 'acc')}
                            className="px-3 py-1.5 rounded-lg bg-[#1A1F36]/5 hover:bg-[#1A1F36]/10 text-xs font-black text-[#1A1F36] transition-colors"
                          >
                            {copiedPayoutField === 'acc' ? '✓ Copied' : 'Copy A/C'}
                          </button>
                        </div>

                        <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-[#1A1F36]/8">
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-[#8896A4] block">IFSC Code</span>
                            <span className="text-sm font-black text-[#1A1F36] font-mono select-all">
                              {approvingPayout.payout_account.ifsc}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyPayout(approvingPayout.payout_account.ifsc, 'ifsc')}
                            className="px-3 py-1.5 rounded-lg bg-[#1A1F36]/5 hover:bg-[#1A1F36]/10 text-xs font-black text-[#1A1F36] transition-colors"
                          >
                            {copiedPayoutField === 'ifsc' ? '✓ Copied' : 'Copy IFSC'}
                          </button>
                        </div>

                        <div className="bg-white p-3 rounded-xl border border-[#1A1F36]/8">
                          <span className="text-[10px] font-black uppercase tracking-wider text-[#8896A4] block">Account Holder / Beneficiary</span>
                          <span className="text-sm font-bold text-[#1A1F36]">
                            {approvingPayout.payout_account.beneficiary_name || approvingPayout.providerName}
                          </span>
                        </div>

                        {approvingPayout.payout_account.bank_name && (
                          <div className="bg-white p-3 rounded-xl border border-[#1A1F36]/8">
                            <span className="text-[10px] font-black uppercase tracking-wider text-[#8896A4] block">Bank Name</span>
                            <span className="text-sm font-bold text-[#1A1F36]">{approvingPayout.payout_account.bank_name}</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Fallback: No Account Info */
                      <div className="bg-white p-4 rounded-xl text-center border border-[#1A1F36]/8">
                        <p className="text-sm font-bold text-[#1A1F36]">{approvingPayout.providerName}</p>
                        <p className="text-xs text-[#8896A4] mt-1">No custom bank or UPI account record found. Please verify payment details with provider directly before marking as paid.</p>
                      </div>
                    )}
                  </div>

                  {/* Payment Reference Input */}
                  <div className="mb-6">
                    <label className="block text-xs font-black uppercase tracking-wider text-[#8896A4] mb-2">
                      Payment Reference / Bank UTR (Optional)
                    </label>
                    <input
                      type="text"
                      value={approvalRef}
                      onChange={(e) => setApprovalRef(e.target.value)}
                      placeholder="e.g. UPI Ref 429183491028 or IMPS 981240"
                      className="w-full rounded-xl border border-[#1A1F36]/10 px-4 py-3 text-sm font-bold outline-none focus:border-[#5C7A6B]"
                    />
                  </div>

                  {/* Action Buttons */}
                  <div className="flex justify-end gap-3 border-t border-[#1A1F36]/8 pt-4">
                    <button
                      type="button"
                      onClick={() => setApprovingPayout(null)}
                      className="rounded-xl border border-[#1A1F36]/10 px-4 py-2.5 text-xs font-black uppercase tracking-wider hover:bg-slate-50 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={approvalSubmitting}
                      onClick={handleConfirmPayoutApproval}
                      className="rounded-xl bg-[#5C7A6B] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-[#486355] transition-colors disabled:opacity-50 flex items-center gap-2"
                    >
                      {approvalSubmitting ? 'Confirming...' : '✓ Confirm & Mark Paid'}
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </motion.div>

        ) : false ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-6 md:p-8 max-w-[1500px] mx-auto space-y-5">
            <div><p className="text-xs font-black uppercase tracking-[0.18em] text-[#C4622D]">{adminTab === 'provider-wallets' ? 'Provider Wallets' : 'Payments'}</p><h2 className="text-3xl font-black text-[#1A1F36]">{adminTab === 'provider-wallets' ? 'Provider Wallets' : 'Payment Management'}</h2></div>
            {adminTab === 'provider-wallets' ? (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">{doctors.map(doc => {
                const pending = transactions.filter(tx => tx.doctor_id === doc.doctor_id && tx.type === 'CONSULTATION_PAYOUT' && String(tx.payout_status || 'PENDING').toUpperCase() === 'PENDING');
                const processed = transactions.filter(tx => tx.doctor_id === doc.doctor_id && String(tx.payout_status || '').toUpperCase() === 'PROCESSED');
                return <div key={doc.doctor_id} className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]"><div className="flex items-start justify-between"><div><h3 className="text-lg font-black text-[#1A1F36]">{doc.full_name}</h3><p className="text-sm font-bold text-[#8896A4]">Transaction History</p></div><p className="text-2xl font-black text-[#1A1F36]">₹{Number(doc.balance || 0).toLocaleString('en-IN')}</p></div><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-[#D89A3D]/12 p-4"><p className="text-xs font-black text-[#B7792F]">Pending Payouts</p><p className="text-xl font-black">{pending.length}</p></div><div className="rounded-2xl bg-[#5C7A6B]/12 p-4"><p className="text-xs font-black text-[#5C7A6B]">Processed</p><p className="text-xl font-black">{processed.length}</p></div></div>{pending[0] && <button onClick={() => handleProcessRazorpayPayout(pending[0].id, doc.full_name, pending[0].amount)} className="mt-4 rounded-xl bg-[#1A1F36] px-4 py-3 text-xs font-black uppercase tracking-wider text-white">Approve Payout</button>}</div>
              })}</div>
            ) : (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
                {[{label:'Consultation Payments', rows:consultationPayments},{label:'Membership Payments', rows:membershipPayments},{label:'Refunds', rows:refunds},{label:'Razorpay Transactions', rows:razorpayTransactions}].map(group => <div key={group.label} className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]"><h3 className="text-sm font-black uppercase tracking-widest text-[#1A1F36]">{group.label}</h3><p className="mt-2 text-3xl font-black">₹{group.rows.reduce((sum:any, p:any) => sum + Number(p.amount || 0), 0).toLocaleString('en-IN')}</p><div className="mt-4 space-y-3">{group.rows.slice(0,5).map((p:any) => <div key={p.id || p.transaction_id} className="rounded-xl bg-[#F5F0EB]/65 p-3 text-xs font-bold text-[#40516A]"><p>{p.transaction_id || p.id}</p><p>₹{Number(p.amount || 0).toLocaleString('en-IN')} · {p.status}</p></div>)}</div></div>)}
              </div>
            )}
          </motion.div>

        ) : false && activeView === 'connections' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="p-8 md:p-12 max-w-5xl mx-auto">
            {selectedConnection ? (
              <div className="space-y-6">
                <div className="flex items-center gap-4 mb-8">
                  <button onClick={() => setSelectedConnection(null)} className="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2 px-4 rounded-xl text-sm transition-all flex items-center gap-2">
                    ← Back
                  </button>
                  <h2 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                    <Link2 className="w-8 h-8 text-indigo-500 bg-indigo-50 p-1.5 rounded-xl"/> Connection Details
                  </h2>
                </div>

                {/* Doctor info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
                    <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2"><Stethoscope className="w-4 h-4"/> Doctor</h3>
                    <p className="text-2xl font-black text-slate-900">{selectedConnection.doctor_name}</p>
                    <p className="text-xs text-slate-500 font-mono mt-2 bg-slate-50 px-3 py-1 rounded-lg inline-block">ID: {selectedConnection.doctor_id}</p>
                  </div>
                  <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
                    <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2"><User className="w-4 h-4"/> Patient</h3>
                    <p className="text-2xl font-black text-slate-900">{selectedConnection.patient_name}</p>
                    <p className="text-xs text-slate-500 font-mono mt-2 bg-slate-50 px-3 py-1 rounded-lg inline-block">ID: {selectedConnection.patient_id}</p>
                    {selectedConnection.patient_phone && <p className="text-xs text-slate-500 font-bold mt-1">📞 {selectedConnection.patient_phone}</p>}
                    {selectedConnection.patient_age && <p className="text-xs text-slate-500 font-bold mt-0.5">Age: {selectedConnection.patient_age}</p>}
                  </div>
                </div>

                {/* Consultation details */}
                <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
                  <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2"><Clock className="w-4 h-4"/> Consultation</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-slate-50 rounded-2xl p-4 text-center">
                      <p className="text-xs font-black text-slate-400 uppercase tracking-wider mb-1">Status</p>
                      <span className={`text-sm font-black uppercase px-3 py-1 rounded-full ${selectedConnection.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : selectedConnection.status === 'attended' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>{selectedConnection.status}</span>
                    </div>
                    <div className="bg-slate-50 rounded-2xl p-4 text-center">
                      <p className="text-xs font-black text-slate-400 uppercase tracking-wider mb-1">Date</p>
                      <p className="font-black text-slate-900 text-sm">{selectedConnection.booking_date || '—'}</p>
                    </div>
                    <div className="bg-slate-50 rounded-2xl p-4 text-center">
                      <p className="text-xs font-black text-slate-400 uppercase tracking-wider mb-1">Time</p>
                      <p className="font-black text-slate-900 text-sm">{selectedConnection.booking_time || '—'}</p>
                    </div>
                    <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4 text-center">
                      <p className="text-xs font-black text-indigo-400 uppercase tracking-wider mb-1 flex items-center justify-center gap-1"><Timer className="w-3 h-3"/> Call Duration</p>
                      <p className="font-black text-indigo-700 text-sm">{fmtDuration(selectedConnection.call_started_at, selectedConnection.call_ended_at)}</p>
                    </div>
                  </div>
                </div>

                {/* Prescription */}
                <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
                  <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2"><Pill className="w-4 h-4"/> Prescription</h3>
                  {selectedConnection.prescription_type ? (
                    <div className="space-y-3">
                      <div className="flex gap-3 flex-wrap">
                        <span className={`font-black px-4 py-2 rounded-xl text-sm border ${selectedConnection.prescription_type === 'none' ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-indigo-50 border-indigo-200 text-indigo-700'}`}>
                          {selectedConnection.prescription_type === 'none' ? '🚫 No Prescription' : selectedConnection.prescription_type === 'Oral' ? '💊 Oral' : '💉 Injectable'}
                        </span>
                      </div>
                      {selectedConnection.prescription_text && (
                        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 mt-3">
                          <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Doctor's Notes</p>
                          <p className="text-slate-800 font-semibold text-sm leading-relaxed whitespace-pre-wrap">{selectedConnection.prescription_text}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-slate-400 font-semibold text-sm">No prescription written yet</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center py-32">
                <div className="w-20 h-20 bg-indigo-50 rounded-3xl flex items-center justify-center mb-6 mx-auto">
                  <Link2 className="w-10 h-10 text-indigo-400"/>
                </div>
                <h3 className="text-xl font-black text-slate-700">Select a Connection</h3>
                <p className="text-slate-400 font-semibold mt-2 text-sm">Click any pair on the left to see full details</p>
              </div>
            )}
          </motion.div>
        ) : Boolean(false) ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="p-8 md:p-12 max-w-6xl mx-auto space-y-10">
            <div className="flex justify-between items-center mb-8">
              <div>
                <h2 className="text-4xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                  <Wallet className="w-10 h-10 text-indigo-500 bg-indigo-50 p-2 rounded-2xl"/> Payout Requests
                </h2>
                <p className="text-slate-500 font-bold mt-2">Approve RazorpayX consultation payouts and track doctor wallet transfers.</p>
              </div>
              <button 
                onClick={() => fetchPayoutsData(true)} 
                className="bg-white border border-slate-200 hover:border-indigo-200 text-slate-700 hover:text-indigo-600 font-bold px-5 py-3 rounded-2xl text-xs shadow-sm transition-all flex items-center gap-2 hover:-translate-y-0.5 active:scale-95"
              >
                <RefreshCw className={`w-4 h-4 ${payoutLoading ? 'animate-spin' : ''}`}/> Refresh Data
              </button>
            </div>

            {/* PENDING RAZORPAYX CONSULTATION PAYOUTS */}
            <div className="bg-white rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 p-10">
              <h3 className="text-xl font-black text-slate-900 mb-8 flex items-center gap-3">
                <DollarSign className="w-6 h-6 text-indigo-500 bg-indigo-50 p-1.5 rounded-xl"/> Pending Consultation Payouts
              </h3>
              {transactions.filter(tx => tx.type === 'CONSULTATION_PAYOUT' && (tx.payout_status || 'PENDING') === 'PENDING' && !tx.razorpay_payout_id).length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-16">
                  <CheckCircle2 className="w-12 h-12 text-gray-300 mb-4" />
                  <h3 className="text-base font-semibold text-gray-500 mb-1">No pending consultation payouts</h3>
                  <p className="text-sm text-gray-400 max-w-xs mx-auto">Completed paid consultations will appear here after the doctor wallet is credited.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {transactions.filter(tx => tx.type === 'CONSULTATION_PAYOUT' && (tx.payout_status || 'PENDING') === 'PENDING' && !tx.razorpay_payout_id).map((tx: any, index: number) => {
                    const doc = doctors.find(d => d.doctor_id === tx.doctor_id);
                    return (
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                        key={tx.id}
                        className="flex flex-col md:flex-row md:items-center justify-between p-6 rounded-3xl border border-indigo-200 bg-indigo-50/50 gap-4 transition-colors hover:bg-indigo-50 hover:border-indigo-300 shadow-sm hover:shadow-md"
                      >
                        <div>
                          <h4 className="font-black text-slate-800 text-lg leading-tight">{doc?.full_name || 'Dr. Doctor'}</h4>
                          <p className="text-xs text-slate-500 font-bold mt-1.5">Appointment: {tx.appointment_id || 'Not linked'}</p>
                          <p className="text-xs text-slate-400 font-bold mt-1 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5"/> Credited: {tx.created_at ? tx.created_at ? new Date(tx.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'N/A' : 'N/A'}
                          </p>
                          <span className="text-[10px] font-black text-indigo-700 bg-indigo-100 uppercase tracking-widest px-2.5 py-1 rounded-md mt-3 inline-block">RazorpayX Pending</span>
                        </div>
                        <div className="flex items-center gap-6 self-end md:self-auto">
                          <p className="text-3xl font-black text-slate-900">₹{Number(tx.amount ?? 0).toLocaleString('en-IN')}</p>
                          <button
                            onClick={() => handleProcessRazorpayPayout(tx.id, doc?.full_name, tx.amount)}
                            className="bg-[#1A1F36] hover:bg-[#11162A] text-white font-black py-4 px-6 rounded-2xl text-xs transition-all shadow-md flex items-center gap-2 hover:-translate-y-0.5 active:scale-95"
                          >
                            <DollarSign className="w-4 h-4"/> Approve RazorpayX
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* PENDING WITHDRAWAL REQUESTS */}
            <div className="bg-white rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 p-10">
              <h3 className="text-xl font-black text-slate-900 mb-8 flex items-center gap-3">
                <Clock className="w-6 h-6 text-amber-500 bg-amber-50 p-1.5 rounded-xl"/> Pending Withdrawal Requests
              </h3>
              {transactions.filter(tx => tx.type === 'withdrawal' && tx.status !== 'paid' && tx.status !== 'approved' && tx.status !== 'completed').length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-16">
                  <CheckCircle2 className="w-12 h-12 text-gray-300 mb-4" />
                  <h3 className="text-base font-semibold text-gray-500 mb-1">All cleared!</h3>
                  <p className="text-sm text-gray-400 max-w-xs mx-auto">No pending withdrawal requests from doctors.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {transactions.filter(tx => tx.type === 'withdrawal' && tx.status !== 'paid' && tx.status !== 'approved' && tx.status !== 'completed').map((tx: any, index: number) => {
                    const doc = doctors.find(d => d.doctor_id === tx.doctor_id);
                    return (
                      <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                        key={tx.id} 
                        className="flex flex-col md:flex-row md:items-center justify-between p-6 rounded-3xl border border-orange-200 bg-orange-50/50 gap-4 transition-colors hover:bg-orange-50 hover:border-orange-300 cursor-pointer shadow-sm hover:shadow-md"
                      >
                        <div>
                          <h4 className="font-black text-slate-800 text-lg leading-tight">{doc?.full_name || 'Dr. Doctor'}</h4>
                          <p className="text-xs text-slate-400 font-bold mt-1.5 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5"/> Requested: {tx.created_at ? tx.created_at ? new Date(tx.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'N/A' : 'N/A'}</p>
                          <span className="text-[10px] font-black text-amber-700 bg-amber-100 uppercase tracking-widest px-2.5 py-1 rounded-md mt-3 inline-block">Pending Payout</span>
                        </div>
                        <div className="flex items-center gap-6 self-end md:self-auto">
                          <p className="text-3xl font-black text-slate-900">₹{Number(tx.amount ?? 0).toLocaleString('en-IN')}</p>
                          <button 
                            onClick={() => handleMarkAsPaid(tx.id, doc?.full_name, tx.amount)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-black py-4 px-6 rounded-2xl text-xs transition-all shadow-md flex items-center gap-2 hover:-translate-y-0.5 active:scale-95"
                          >
                            <CheckCircle2 className="w-4 h-4"/> Mark as Paid (Offline)
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* RAZORPAYX PAYOUT STATUS */}
            <div className="bg-white rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 p-10">
              <h3 className="text-xl font-black text-slate-900 mb-8 flex items-center gap-3">
                <Activity className="w-6 h-6 text-blue-500 bg-blue-50 p-1.5 rounded-xl"/> RazorpayX Consultation Payout Status
              </h3>
              {transactions.filter(tx => tx.type === 'CONSULTATION_PAYOUT' && ['PROCESSING', 'PROCESSED', 'FAILED'].includes(String(tx.payout_status || '').toUpperCase())).length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-16 px-4 border-2 border-dashed border-slate-200 rounded-[2rem] bg-slate-50/50">
                  <div className="w-20 h-20 bg-white rounded-3xl shadow-sm border border-slate-100 flex items-center justify-center mb-6">
                    <Activity className="w-10 h-10 text-blue-400" />
                  </div>
                  <h3 className="text-xl font-black text-slate-700 mb-2">No RazorpayX payouts yet</h3>
                  <p className="text-sm font-semibold text-slate-400 max-w-[280px]">Approved consultation payouts will move here until the RazorpayX webhook confirms success.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {transactions.filter(tx => tx.type === 'CONSULTATION_PAYOUT' && ['PROCESSING', 'PROCESSED', 'FAILED'].includes(String(tx.payout_status || '').toUpperCase())).map((tx: any, index: number) => {
                    const doc = doctors.find(d => d.doctor_id === tx.doctor_id);
                    const status = String(tx.payout_status || '').toUpperCase();
                    const badgeClass = status === 'PROCESSED'
                      ? 'bg-emerald-100 text-emerald-700'
                      : status === 'FAILED'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-700';
                    return (
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                        key={tx.id}
                        className="flex flex-col md:flex-row md:items-center justify-between p-5 rounded-[1.8rem] border border-slate-100 hover:bg-gray-50 transition-colors gap-4"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center shadow-inner">
                            <DollarSign className="w-6 h-6"/>
                          </div>
                          <div>
                            <p className="font-black text-slate-800 text-base">Consultation payout to {doc?.full_name || 'Dr. Doctor'}</p>
                            <p className="text-xs text-slate-400 font-bold mt-1">RazorpayX ID: {tx.razorpay_payout_id || 'Pending'}</p>
                            <p className="text-xs text-slate-400 font-bold mt-1">Appointment: {tx.appointment_id || 'Not linked'}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-black text-xl text-slate-900">₹{Number(tx.amount ?? 0).toLocaleString('en-IN')}</p>
                          <span className={`text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md mt-1.5 inline-block ${badgeClass}`}>{status}</span>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* COMPLETED PAYOUTS HISTORY */}
            <div className="bg-white rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 p-10">
              <h3 className="text-xl font-black text-slate-900 mb-8 flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 bg-emerald-50 p-1.5 rounded-xl"/> Payout History
              </h3>
              {transactions.filter(tx => tx.type === 'withdrawal' && (tx.status === 'paid' || tx.status === 'approved' || tx.status === 'completed')).length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-16 px-4 border-2 border-dashed border-slate-200 rounded-[2rem] bg-slate-50/50">
                  <div className="w-20 h-20 bg-white rounded-3xl shadow-sm border border-slate-100 flex items-center justify-center mb-6">
                    <CheckCircle2 className="w-10 h-10 text-emerald-400" />
                  </div>
                  <h3 className="text-xl font-black text-slate-700 mb-2">No completed payouts</h3>
                  <p className="text-sm font-semibold text-slate-400 max-w-[250px]">No completed payouts history found.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {transactions.filter(tx => tx.type === 'withdrawal' && (tx.status === 'paid' || tx.status === 'approved' || tx.status === 'completed')).map((tx: any, index: number) => {
                    const doc = doctors.find(d => d.doctor_id === tx.doctor_id);
                    return (
                      <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                        key={tx.id} 
                        className="flex items-center justify-between p-5 rounded-[1.8rem] border border-slate-100 hover:bg-gray-50 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-inner">
                            <ArrowDownToLine className="w-6 h-6"/>
                          </div>
                          <div>
                            <p className="font-black text-slate-800 text-base">Payout to {doc?.full_name || 'Dr. Doctor'}</p>
                            <p className="text-xs text-slate-400 font-bold mt-1">{tx.created_at ? new Date(tx.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'N/A'}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-black text-xl text-emerald-600">-₹{Number(tx.amount ?? 0).toLocaleString('en-IN')}</p>
                          <span className="text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-700 mt-1.5 inline-block">Paid Offline</span>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        ) : activeView === 'staff' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="p-8 md:p-12 max-w-4xl mx-auto space-y-8">
            {selectedStaff ? (
              <div className="bg-white/80 backdrop-blur-xl p-10 rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100">
                <div className="flex items-center gap-4 mb-8">
                  <button
                    onClick={() => setSelectedStaff(null)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2 px-4 rounded-xl text-sm transition-all"
                  >
                    ← Back to Appoint Form
                  </button>
                  <h2 className="text-3xl font-black text-slate-900 tracking-tight">Staff Member Details</h2>
                </div>

                <div className="space-y-6">
                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                    <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Full Name</p>
                    <p className="text-xl font-black text-slate-800">{selectedStaff.first_name} {selectedStaff.last_name}</p>
                  </div>

                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                    <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Assigned Role</p>
                    <span className={`text-sm font-black uppercase px-3 py-1 rounded-full inline-block mt-1 ${selectedStaff.role === 'admin' ? 'bg-purple-100 text-purple-700 border border-purple-200' : selectedStaff.role === 'doctor' ? 'bg-blue-100 text-blue-700 border border-blue-200' : selectedStaff.role === 'dietitian' ? 'bg-amber-100 text-amber-700 border border-amber-200' : 'bg-emerald-100 text-emerald-700 border border-emerald-200'}`}>
                      {selectedStaff.role}
                    </span>
                  </div>

                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                    <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Phone Number</p>
                    <p className="text-lg font-bold text-slate-700">{selectedStaff.phone_number || 'N/A'}</p>
                  </div>

                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                    <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Unique User ID</p>
                    <p className="text-sm font-mono text-slate-500">{selectedStaff.id}</p>
                  </div>
                </div>

                {/* Remove Staff Action */}
                <div className="mt-8 pt-6 border-t border-slate-100 flex flex-col gap-4">
                  {selectedStaff.id === adminUser?.id ? (
                    <div className="bg-rose-50 text-rose-700 p-4 rounded-2xl border border-rose-100 text-xs font-black text-center uppercase tracking-wider">
                      🛡️ Currently Logged In (Self-deletion Blocked)
                    </div>
                  ) : (
                    <button
                      onClick={() => handleRemoveStaff(selectedStaff)}
                      disabled={staffDeleting}
                      className="w-full flex items-center justify-center gap-3 px-6 py-4 rounded-2xl text-sm font-black text-white bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 transition-all duration-300 shadow-lg hover:shadow-rose-600/20 hover:-translate-y-0.5 active:scale-[0.98] active:translate-y-0"
                    >
                      {staffDeleting ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          Removing Staff Member...
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-5 h-5"/>
                          Remove Staff Member / Doctor
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="bg-white/80 backdrop-blur-xl p-10 rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100">
                <h2 className="text-3xl font-black text-slate-900 mb-2 tracking-tight flex items-center gap-3">
                  <ShieldCheck className="w-8 h-8 text-indigo-500 bg-indigo-50/80 p-1.5 rounded-xl"/> Appoint New Clinician / Staff
                </h2>
                <p className="text-slate-500 font-semibold text-sm mb-8">
                  Appoint a new administrator, doctor (physician), dietitian, or fitness trainer. Credentials will bypass email confirmation requirements.
                </p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!adminUser) return;
                    if (!staffEmail || !staffPassword || !staffFirstName || !staffLastName) {
                      alert('Please fill in all required fields.');
                      return;
                    }
                    setStaffSubmitting(true);
                    try {
                      const res = await adminFetch('/api/admin/users', {
                        method: 'POST',
                        body: JSON.stringify({
                          email: staffEmail,
                          password: staffPassword,
                          role: staffRole,
                          firstName: staffFirstName,
                          lastName: staffLastName,
                          phoneNumber: staffPhone,
                          accountNumber: staffAccountNumber,
                          ifsc: staffIfsc,
                          bankName: staffBankName,
                          beneficiaryName: staffBeneficiaryName,
                          upiId: staffUpiId
                        })
                      });

                      if (res.ok) {
                        setCreatedCredentialsModal({
                          isOpen: true,
                          name: `${staffFirstName} ${staffLastName}`.trim(),
                          email: staffEmail,
                          password: staffPassword,
                          role: staffRole
                        });
                        resetStaffForm();
                        await fetchStaffProfiles();
                      } else {
                        const data = await res.json();
                        alert(data.error || 'Failed to appoint staff.');
                      }
                    } catch (err: any) {
                      alert('Error: ' + err.message);
                    } finally {
                      setStaffSubmitting(false);
                    }
                  }}
                  className="space-y-6"
                >
                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-400 uppercase tracking-widest">First Name *</label>
                      <input
                        type="text"
                        required
                        value={staffFirstName}
                        onChange={(e) => setStaffFirstName(e.target.value)}
                        placeholder="First name"
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Last Name *</label>
                      <input
                        type="text"
                        required
                        value={staffLastName}
                        onChange={(e) => setStaffLastName(e.target.value)}
                        placeholder="Last name"
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Email Address *</label>
                      <input
                        type="email"
                        required
                        value={staffEmail}
                        onChange={(e) => setStaffEmail(e.target.value)}
                        placeholder="doctor@8liv.com"
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Generated Password *</label>
                        <button
                          type="button"
                          onClick={() => setStaffPassword(generateRandomPassword())}
                          className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3" /> Regenerate
                        </button>
                      </div>
                      <input
                        type="text"
                        required
                        value={staffPassword}
                        onChange={(e) => setStaffPassword(e.target.value)}
                        placeholder="8Liv@XXXXX"
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-mono font-bold text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-400 uppercase tracking-widest">System Role *</label>
                      <select
                        value={staffRole}
                        onChange={(e: any) => setStaffRole(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                      >
                        <option value="doctor">Doctor (Physician)</option>
                        <option value="dietitian">Dietitian</option>
                        <option value="trainer">Fitness Coach</option>
                        <option value="support_agent">Support Agent (Customer Care)</option>
                        <option value="care_coordinator">Care Coordinator</option>
                        <option value="admin">Administrator</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Phone Number</label>
                      <input
                        type="text"
                        value={staffPhone}
                        onChange={(e) => setStaffPhone(e.target.value)}
                        placeholder="+91 9876543210"
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                      />
                    </div>
                  </div>

                  {/* Bank & Payout Configuration */}
                  <div className="p-6 rounded-3xl bg-slate-50 border border-slate-200 space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black uppercase tracking-widest text-slate-600 flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-indigo-600" /> Bank & UPI Payout Details
                      </h4>
                      <span className="text-[10px] font-bold text-slate-400">Required for doctor wallet payouts</span>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-slate-500">Account Holder Name</label>
                        <input
                          type="text"
                          value={staffBeneficiaryName}
                          onChange={(e) => setStaffBeneficiaryName(e.target.value)}
                          placeholder="e.g. Dr. Jane Doe"
                          className="w-full bg-white border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-slate-500">Bank Account Number</label>
                        <input
                          type="text"
                          value={staffAccountNumber}
                          onChange={(e) => setStaffAccountNumber(e.target.value)}
                          placeholder="Account Number"
                          className="w-full bg-white border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-mono font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-slate-500">IFSC Code</label>
                        <input
                          type="text"
                          value={staffIfsc}
                          onChange={(e) => setStaffIfsc(e.target.value.toUpperCase())}
                          placeholder="e.g. HDFC0001234"
                          className="w-full bg-white border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-mono font-bold text-slate-700 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-slate-500">Bank Name</label>
                        <input
                          type="text"
                          value={staffBankName}
                          onChange={(e) => setStaffBankName(e.target.value)}
                          placeholder="e.g. HDFC Bank"
                          className="w-full bg-white border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-500">UPI ID / VPA</label>
                      <input
                        type="text"
                        value={staffUpiId}
                        onChange={(e) => setStaffUpiId(e.target.value)}
                        placeholder="e.g. doctor@okhdfcbank"
                        className="w-full bg-white border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="pt-4">
                    <button
                      type="submit"
                      disabled={staffSubmitting}
                      className="w-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-black py-4 px-6 rounded-2xl transition-all shadow-lg hover:-translate-y-0.5 active:scale-95 text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {staffSubmitting ? 'Appointing Staff...' : 'Appoint Staff Member'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Staff & Care Team Directory */}
              <div className="bg-white/80 backdrop-blur-xl p-8 rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 mt-8">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
                      <Users className="w-5 h-5 text-indigo-600" />
                      Active Staff & Care Team Directory
                    </h3>
                    <p className="text-xs text-slate-500 font-semibold mt-0.5">
                      Currently registered clinicians, dietitians, fitness coaches, and customer care personnel.
                    </p>
                  </div>
                  <span className="text-xs font-black bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full border border-indigo-100">
                    {allStaff.length} Members
                  </span>
                </div>

                {allStaff.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8 font-semibold">
                    No staff members loaded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-black text-slate-400 uppercase tracking-wider">
                          <th className="py-3 px-4">Staff Member</th>
                          <th className="py-3 px-4">Role</th>
                          <th className="py-3 px-4">Contact</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {allStaff.map((staff: any) => {
                          const role = String(staff.role || '').toLowerCase()
                          const roleBadgeStyle = 
                            role === 'support_agent' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' :
                            role === 'care_coordinator' ? 'bg-teal-100 text-teal-800 border-teal-200' :
                            role === 'doctor' ? 'bg-blue-100 text-blue-800 border-blue-200' :
                            role === 'dietitian' ? 'bg-amber-100 text-amber-800 border-amber-200' :
                            role === 'trainer' || role === 'fitness_coach' ? 'bg-indigo-100 text-indigo-800 border-indigo-200' :
                            role === 'admin' ? 'bg-purple-100 text-purple-800 border-purple-200' :
                            'bg-slate-100 text-slate-800 border-slate-200'

                          const roleLabel =
                            role === 'support_agent' ? 'Support Agent (Customer Care)' :
                            role === 'care_coordinator' ? 'Care Coordinator' :
                            role === 'doctor' ? 'Doctor (Physician)' :
                            role === 'dietitian' ? 'Dietitian' :
                            role === 'trainer' || role === 'fitness_coach' ? 'Fitness Coach' :
                            role === 'admin' ? 'Administrator' :
                            role.toUpperCase()

                          return (
                            <tr key={staff.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4">
                                <p className="font-extrabold text-slate-900">
                                  {staff.first_name} {staff.last_name}
                                </p>
                                <p className="text-[11px] text-slate-400 font-mono mt-0.5">{staff.email}</p>
                              </td>
                              <td className="py-3 px-4">
                                <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border inline-block ${roleBadgeStyle}`}>
                                  {roleLabel}
                                </span>
                              </td>
                              <td className="py-3 px-4 font-semibold text-slate-600">
                                {staff.phone_number || '—'}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => setSelectedStaff(staff)}
                                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-xl transition-all cursor-pointer"
                                >
                                  View / Manage
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
          </motion.div>
        ) : activeView === 'membership-plans' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="p-8 md:p-12 max-w-6xl mx-auto space-y-10">
            {/* Header */}
            <div>
              <span className="text-xs font-black text-indigo-600 uppercase tracking-widest">Admin Configuration</span>
              <h2 className="text-3xl font-black text-slate-900 tracking-tight mt-1 flex items-center gap-3">
                <BadgeCheck className="w-8 h-8 text-indigo-600 bg-indigo-50 p-1.5 rounded-xl"/> 
                Treatment Plans & Pricing Engine
              </h2>
              <p className="text-slate-500 font-semibold text-sm mt-1">
                Database-driven treatment plans, arbitrary durations (1, 2, 3, 6, 10, 12+ months), authoritative pricing, discounts, and availability.
              </p>
            </div>

            {/* Overview KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                <p className="text-xs font-black text-slate-400 uppercase tracking-wider">Total Programs</p>
                <p className="text-3xl font-black text-slate-800 mt-2">{plans.length}</p>
                <p className="text-xs text-slate-400 font-medium mt-1">Configured in database</p>
              </div>
              <div className="bg-emerald-50/60 p-6 rounded-3xl border border-emerald-100 shadow-sm">
                <p className="text-xs font-black text-emerald-600 uppercase tracking-wider">Active Plans</p>
                <p className="text-3xl font-black text-emerald-700 mt-2">
                  {plans.filter((p: any) => p.status === 'ACTIVE' || (p.is_active && !p.status)).length}
                </p>
                <p className="text-xs text-emerald-600/80 font-medium mt-1">Visible & purchasable by patients</p>
              </div>
              <div className="bg-amber-50/60 p-6 rounded-3xl border border-amber-100 shadow-sm">
                <p className="text-xs font-black text-amber-600 uppercase tracking-wider">Inactive / Draft Plans</p>
                <p className="text-3xl font-black text-amber-700 mt-2">
                  {plans.filter((p: any) => p.status === 'INACTIVE' || p.status === 'ARCHIVED' || p.is_active === false).length}
                </p>
                <p className="text-xs text-amber-600/80 font-medium mt-1">Hidden from patient checkout</p>
              </div>
            </div>

            {/* Configured Treatment Plans Table */}
            <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
              <div className="p-8 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h3 className="text-xl font-black text-slate-900">Configured Treatment Programs</h3>
                  <p className="text-xs text-slate-400 font-semibold mt-0.5">Admin-controlled database records currently served via authoritative pricing API</p>
                </div>
                <button
                  onClick={() => { resetPlanForm(); setSelectedPlan(null); }}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-5 rounded-2xl text-xs transition-all shadow-md flex items-center gap-2"
                >
                  + Create New Plan
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-black text-slate-400 uppercase tracking-wider">
                      <th className="py-4 px-6">Status</th>
                      <th className="py-4 px-6">Program Name</th>
                      <th className="py-4 px-6">Duration</th>
                      <th className="py-4 px-6">Base Price</th>
                      <th className="py-4 px-6">Discount</th>
                      <th className="py-4 px-6">Final Price</th>
                      <th className="py-4 px-6">Calls Quota</th>
                      <th className="py-4 px-6">Order</th>
                      <th className="py-4 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {plans.map((p: any) => {
                      const isActive = p.status ? p.status === 'ACTIVE' : (p.is_active ?? true);
                      const duration = p.duration_months || 1;
                      const base = p.base_price ?? (p.price_monthly ? p.price_monthly * duration : 0);
                      const discountPct = p.discount_percentage ?? p.discount_percent ?? 0;
                      const discountAmt = p.discount_amount ?? Math.round((base * discountPct) / 100);
                      const finalPr = p.final_price ?? (base - discountAmt);

                      return (
                        <tr key={p.id || p.name} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-4 px-6">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                              isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                              {isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-4 px-6">
                            <p className="font-bold text-slate-900">{p.name}</p>
                            {p.description && <p className="text-xs text-slate-400 truncate max-w-xs">{p.description}</p>}
                          </td>
                          <td className="py-4 px-6 font-bold text-indigo-600">
                            {duration} {duration === 1 ? 'Month' : 'Months'}
                          </td>
                          <td className="py-4 px-6 font-bold text-slate-700">
                            ₹{Number(base).toLocaleString('en-IN')}
                          </td>
                          <td className="py-4 px-6">
                            {discountPct > 0 ? (
                              <span className="font-bold text-emerald-600">
                                {discountPct}% (-₹{Number(discountAmt).toLocaleString('en-IN')})
                              </span>
                            ) : (
                              <span className="text-slate-400 font-medium">0%</span>
                            )}
                          </td>
                          <td className="py-4 px-6 font-black text-slate-900">
                            ₹{Number(finalPr).toLocaleString('en-IN')}
                          </td>
                          <td className="py-4 px-6">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg">
                              <span title="Doctor Calls">👨‍⚕️ {p.metadata?.max_consultations?.doctor ?? (duration === 1 ? 1 : duration)}</span>
                              <span className="text-slate-300">|</span>
                              <span title="Dietitian Calls">🥗 {p.metadata?.max_consultations?.dietitian ?? (duration === 1 ? 1 : duration)}</span>
                              <span className="text-slate-300">|</span>
                              <span title="Fitness Coach Calls">💪 {p.metadata?.max_consultations?.fitness_coach ?? (duration === 1 ? 1 : duration)}</span>
                            </span>
                          </td>
                          <td className="py-4 px-6 text-xs font-bold text-slate-400">
                            #{p.display_order ?? 0}
                          </td>
                          <td className="py-4 px-6 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleEditPlan(p)}
                                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-1.5 rounded-xl text-xs transition"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleTogglePlanStatus(p)}
                                className={`font-bold px-3 py-1.5 rounded-xl text-xs transition ${
                                  isActive ? 'bg-rose-50 text-rose-600 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                                }`}
                              >
                                {isActive ? 'Deactivate' : 'Activate'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Plan Configuration / Edit Form */}
            <div className="bg-white/80 backdrop-blur-xl p-10 rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                    <ShieldCheck className="w-7 h-7 text-indigo-500 bg-indigo-50 p-1.5 rounded-xl"/> 
                    {selectedPlan ? `Edit Program: ${selectedPlan.name}` : 'Create New Treatment Program'}
                  </h2>
                  <p className="text-slate-500 font-semibold text-sm mt-1">
                    Configure arbitrary duration in months, base price, and discount percentage. Discount amounts and final prices are derived server-side.
                  </p>
                </div>
                {selectedPlan && (
                  <button
                    onClick={() => { setSelectedPlan(null); resetPlanForm(); }}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2 px-4 rounded-xl text-xs transition-all"
                  >
                    + Create New Instead
                  </button>
                )}
              </div>

              {/* Dynamic Live Calculation Preview Banner */}
              {(() => {
                const parsedBase = parseFloat(planPrice) || 0;
                let parsedFinal = parseFloat(planFirstTimePrice) || 0;
                let parsedPct = Math.min(100, Math.max(0, parseFloat(planDiscountPercent) || 0));
                const parsedDur = Math.max(1, parseInt(planDurationMonths) || 1);
                
                if (planFirstTimePrice && !isNaN(parseFloat(planFirstTimePrice))) {
                  parsedFinal = Math.min(parsedBase, Math.max(0, parseFloat(planFirstTimePrice)));
                } else {
                  parsedFinal = Math.max(0, parsedBase - Math.round((parsedBase * parsedPct) / 100));
                }
                const calcDisc = Math.max(0, parsedBase - parsedFinal);
                if (parsedBase > 0 && planFirstTimePrice) {
                  parsedPct = Math.round((calcDisc / parsedBase) * 100);
                }
                const calcMonthly = Math.round(parsedFinal / parsedDur);

                return (
                  <div className="bg-gradient-to-r from-indigo-50/80 to-teal-50/80 border border-indigo-100 p-6 rounded-2xl mb-8">
                    <p className="text-xs font-black text-indigo-900 uppercase tracking-widest mb-3">Live Server Calculation Preview (Dual-Tier Pricing)</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-left">
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Real / Renewal Price (Returning)</p>
                        <p className="text-lg font-black text-slate-800">₹{parsedBase.toLocaleString('en-IN')}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">First-Time Offer Price (New User)</p>
                        <p className="text-xl font-black text-indigo-600">₹{parsedFinal.toLocaleString('en-IN')}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">First-Time Discount ({parsedPct}%)</p>
                        <p className="text-lg font-black text-emerald-600">-₹{calcDisc.toLocaleString('en-IN')}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Monthly Equiv. (First Time)</p>
                        <p className="text-lg font-bold text-slate-700">₹{calcMonthly.toLocaleString('en-IN')}/mo</p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!adminUser) return;
                  if (!planName || !planPrice || !planDurationMonths) {
                    alert('Please fill in Plan Name, Duration (Months), and Real / Renewal Price.');
                    return;
                  }
                  setPlanSubmitting(true);
                  try {
                    const parsedFeatures = planFeatures.split(',').map(f => f.trim()).filter(f => f.length > 0);
                    const res = await adminFetch('/api/admin/plans', {
                      method: 'POST',
                      body: JSON.stringify({
                        id: planId || undefined,
                        name: planName,
                        durationMonths: parseInt(planDurationMonths),
                        doctorConsultations: parseInt(planDoctorConsultations) || parseInt(planDurationMonths) || 1,
                        dietitianConsultations: parseInt(planDietitianConsultations) || parseInt(planDurationMonths) || 1,
                        fitnessCoachConsultations: parseInt(planFitnessCoachConsultations) || parseInt(planDurationMonths) || 1,
                        basePrice: parseFloat(planPrice),
                        firstTimePrice: planFirstTimePrice ? parseFloat(planFirstTimePrice) : undefined,
                        discountPercentage: parseFloat(planDiscountPercent || '0'),
                        description: planDescription,
                        displayOrder: parseInt(planDisplayOrder || '1'),
                        features: parsedFeatures,
                        status: planIsActive ? 'ACTIVE' : 'INACTIVE',
                        validFrom: planValidFrom ? new Date(planValidFrom).toISOString() : null,
                        validUntil: planValidUntil ? new Date(planValidUntil).toISOString() : null,
                      })
                    });

                    if (res.ok) {
                      alert('Treatment program configuration saved successfully! ✅');
                      resetPlanForm();
                      setSelectedPlan(null);
                      await fetchPlans();
                    } else {
                      const data = await res.json();
                      alert(data.error || 'Failed to save treatment program.');
                    }
                  } catch (err: any) {
                    alert('Error: ' + err.message);
                  } finally {
                    setPlanSubmitting(false);
                  }
                }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Plan Name *</label>
                    <input
                      type="text"
                      required
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      placeholder="e.g. 2 Month Treatment Program"
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Duration in Months *</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={planDurationMonths}
                      onChange={(e) => setPlanDurationMonths(e.target.value)}
                      placeholder="e.g. 1, 2, 3, 6, 10, 12"
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    />
                    <p className="text-[10px] text-slate-400 font-semibold">Provisions monthly treatment cycles upon subscription.</p>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Real / Renewal Price (INR) *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={planPrice}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPlanPrice(val);
                        const bp = parseFloat(val) || 0;
                        const dp = parseFloat(planDiscountPercent) || 0;
                        if (bp > 0 && dp > 0) {
                          setPlanFirstTimePrice(String(Math.round(bp * (1 - dp / 100))));
                        }
                      }}
                      placeholder="e.g. 1820"
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    />
                    <p className="text-[10px] text-slate-400 font-semibold">Standard price for returning subscriber renewals.</p>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-indigo-600 uppercase tracking-widest">First-Time Offer Price (INR) *</label>
                    <input
                      type="number"
                      min="0"
                      value={planFirstTimePrice}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPlanFirstTimePrice(val);
                        const fp = parseFloat(val) || 0;
                        const bp = parseFloat(planPrice) || 0;
                        if (bp > 0 && fp >= 0) {
                          const disc = Math.max(0, bp - fp);
                          setPlanDiscountPercent(String(Math.min(100, Math.round((disc / bp) * 100))));
                        }
                      }}
                      placeholder="e.g. 1470"
                      className="w-full bg-indigo-50/50 border border-indigo-200 rounded-2xl py-3 px-4 text-sm font-bold text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    />
                    <p className="text-[10px] text-indigo-500 font-semibold">One-time introductory price shown to first-time patients.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Discount Percentage (0-100%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={planDiscountPercent}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPlanDiscountPercent(val);
                        const dp = parseFloat(val) || 0;
                        const bp = parseFloat(planPrice) || 0;
                        if (bp > 0) {
                          setPlanFirstTimePrice(String(Math.round(bp * (1 - dp / 100))));
                        }
                      }}
                      placeholder="e.g. 10"
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Display Order</label>
                    <input
                      type="number"
                      value={planDisplayOrder}
                      onChange={(e) => setPlanDisplayOrder(e.target.value)}
                      placeholder="1"
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    />
                  </div>
                  <div className="flex items-center gap-3 pt-6 h-full">
                    <input
                      id="planIsActiveCheckbox"
                      type="checkbox"
                      checked={planIsActive}
                      onChange={(e) => setPlanIsActive(e.target.checked)}
                      className="w-5 h-5 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500"
                    />
                    <label htmlFor="planIsActiveCheckbox" className="text-sm font-bold text-slate-700 cursor-pointer">
                      Plan is Active (Visible during checkout)
                    </label>
                  </div>
                </div>

                <div className="bg-slate-100/70 border border-slate-200/80 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-black text-slate-700 uppercase tracking-wider">
                      Consultation Limits Per Care Specialist (Strict Quota)
                    </p>
                    <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100">
                      Total: {(parseInt(planDoctorConsultations) || 0) + (parseInt(planDietitianConsultations) || 0) + (parseInt(planFitnessCoachConsultations) || 0)} calls
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                        <span>👨‍⚕️</span> Doctor Calls Included *
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={planDoctorConsultations}
                        onChange={(e) => setPlanDoctorConsultations(e.target.value)}
                        placeholder="e.g. 1"
                        className="w-full bg-white border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <p className="text-[10px] text-slate-400">1 mo = 1, 3 mo = 3, 5 mo = 5</p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                        <span>🥗</span> Dietitian Calls Included *
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={planDietitianConsultations}
                        onChange={(e) => setPlanDietitianConsultations(e.target.value)}
                        placeholder="e.g. 1"
                        className="w-full bg-white border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <p className="text-[10px] text-slate-400">1 mo = 1, 3 mo = 3, 5 mo = 5</p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                        <span>💪</span> Fitness Coach Calls Included *
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={planFitnessCoachConsultations}
                        onChange={(e) => setPlanFitnessCoachConsultations(e.target.value)}
                        placeholder="e.g. 1"
                        className="w-full bg-white border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <p className="text-[10px] text-slate-400">1 mo = 1, 3 mo = 3, 5 mo = 5</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Description</label>
                  <input
                    type="text"
                    value={planDescription}
                    onChange={(e) => setPlanDescription(e.target.value)}
                    placeholder="e.g. 2 monthly treatment cycles with personal nutrition and doctor check-ins."
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Plan Features (comma-separated)</label>
                  <textarea
                    rows={3}
                    value={planFeatures}
                    onChange={(e) => setPlanFeatures(e.target.value)}
                    placeholder="Doctor consultations included, Free follow-ups, Dietary guidance, Pharmacy coordination"
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Valid From (Optional)</label>
                    <input
                      type="date"
                      value={planValidFrom}
                      onChange={(e) => setPlanValidFrom(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Valid Until (Optional)</label>
                    <input
                      type="date"
                      value={planValidUntil}
                      onChange={(e) => setPlanValidUntil(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    />
                  </div>
                </div>

                <div className="pt-4">
                  <button
                    type="submit"
                    disabled={planSubmitting}
                    className="w-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-black py-4 px-6 rounded-2xl transition-all shadow-lg hover:-translate-y-0.5 active:scale-95 text-sm flex items-center justify-center gap-2"
                  >
                    {planSubmitting ? 'Saving Configuration...' : selectedPlan ? 'Update Treatment Program' : 'Save New Treatment Program'}
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        ) : activeView === 'dashboard' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="p-6 md:p-8 max-w-[1500px] mx-auto min-h-full"
          >
            <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                  {adminTab === 'analytics' ? 'Platform Analytics' : 'Healthcare Operations Center'}
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  Live clinical volume, membership mix, revenue collections, and provider workload.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => router.push('/admin/coaching-sessions')}
                  className="inline-flex items-center justify-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] shadow-2xs hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                >
                  <Users className="h-3.5 w-3.5 text-[#0D9488]" /> Coaching Join Counts
                </button>
                <button
                  onClick={() => {
                    if (adminTab === 'dashboard' || adminTab === 'analytics') {
                      fetchDashboardData();
                    } else if (adminTab === 'patients') {
                      fetchPatients();
                    } else if (adminTab === 'appointments' || adminTab === 'video-consultations') {
                      fetchConnections();
                    } else if (adminTab === 'providers') {
                      fetchProviders();
                    } else if (adminTab === 'provider-wallets' || adminTab === 'payments') {
                      fetchPayoutsData();
                    } else if (adminTab === 'memberships') {
                      fetchPlans();
                    } else if (adminTab === 'dietitians' || adminTab === 'nutritionists') {
                      fetchStaffProfiles();
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] shadow-2xs hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${dashboardLoading || payoutLoading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {kpiCards.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.label}
                    className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-[#CBD5E1]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-medium text-[#64748B]">{card.label}</p>
                      <div className={`rounded-[10px] p-2 ${toneClasses[card.tone]}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="mt-3 break-words text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">{card.value}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-2">
              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">Revenue Overview</h3>
                    <p className="text-xs text-[#64748B]">14-day collected payments (INR)</p>
                  </div>
                  <span className="text-lg font-bold text-[#0F172A] tabular-nums">
                    ₹{revenueOverviewData.reduce((s, d) => s + Number(d.revenue || 0), 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="mt-4 h-68">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={revenueOverviewData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="revAreaFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0D9488" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={48} />
                      <Tooltip
                        contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', boxShadow: '0 10px 25px -5px rgba(15,23,42,0.08)', fontSize: 12 }}
                        formatter={(value: any) => [`₹${Number(value || 0).toLocaleString('en-IN')}`, 'Revenue']}
                      />
                      <Area type="monotone" dataKey="revenue" stroke="#0D9488" strokeWidth={2.5} fill="url(#revAreaFill)" dot={{ r: 2.5, fill: '#0D9488' }} activeDot={{ r: 5 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">Daily Consultations</h3>
                    <p className="text-xs text-[#64748B]">14-day scheduled &amp; completed volume</p>
                  </div>
                  <span className="text-lg font-bold text-[#0F172A] tabular-nums">
                    {dailyConsultationsData.reduce((s, d) => s + Number(d.consultations || 0), 0)} total
                  </span>
                </div>
                <div className="mt-4 h-68">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyConsultationsData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={32} />
                      <Tooltip
                        contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', boxShadow: '0 10px 25px -5px rgba(15,23,42,0.08)', fontSize: 12 }}
                      />
                      <Bar dataKey="consultations" name="Consultations" fill="#0F172A" radius={[6, 6, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Membership Distribution</h3>
                  <p className="text-xs text-[#64748B]">Patient plan selection breakdown</p>
                  {membershipDistributionData.length === 0 ? (
                    <div className="mt-6 flex h-56 items-center justify-center text-xs font-medium text-[#64748B]">
                      No membership selections recorded yet.
                    </div>
                  ) : (
                    <>
                      <div className="mt-3 h-48">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={membershipDistributionData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={76} paddingAngle={3}>
                              {membershipDistributionData.map(item => <Cell key={item.name} fill={item.color} />)}
                            </Pie>
                            <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="mt-2 space-y-1.5 border-t border-[#F1F5F9] pt-3">
                        {membershipDistributionData.map(item => (
                          <div key={item.name} className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-2 text-[#475569] font-medium">
                              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                              {item.name}
                            </span>
                            <span className="font-semibold text-[#0F172A] tabular-nums">{item.value}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Consultation Status</h3>
                  <p className="text-xs text-[#64748B]">Outcome distribution across all bookings</p>
                  {consultationStatusData.length === 0 ? (
                    <div className="mt-6 flex h-56 items-center justify-center text-xs font-medium text-[#64748B]">
                      No consultations recorded yet.
                    </div>
                  ) : (
                    <>
                      <div className="mt-3 h-48">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={consultationStatusData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={76} paddingAngle={3}>
                              {consultationStatusData.map(item => <Cell key={item.name} fill={item.color} />)}
                            </Pie>
                            <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="mt-2 space-y-1.5 border-t border-[#F1F5F9] pt-3">
                        {consultationStatusData.map(item => (
                          <div key={item.name} className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-2 text-[#475569] font-medium">
                              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                              {item.name}
                            </span>
                            <span className="font-semibold text-[#0F172A] tabular-nums">{item.value}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">Doctor Workload</h3>
                    <p className="text-xs text-[#64748B]">Consultations handled per physician</p>
                  </div>
                  <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                    Top {doctorWorkloadData.length} providers
                  </span>
                </div>
                {doctorWorkloadData.length === 0 ? (
                  <div className="mt-4 flex h-64 items-center justify-center rounded-[10px] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                    No assigned doctor consultations recorded yet.
                  </div>
                ) : (
                  <div className="mt-4 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={doctorWorkloadData} layout="vertical" margin={{ top: 4, right: 20, left: 12, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                        <YAxis type="category" dataKey="name" width={128} tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                        <Bar dataKey="consultations" name="Consultations" fill="#0D9488" radius={[0, 6, 6, 0]} maxBarSize={22} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">Patient Growth</h3>
                    <p className="text-xs text-[#64748B]">Cumulative 30-day onboarding curve</p>
                  </div>
                  <span className="text-lg font-bold text-[#0F172A] tabular-nums">
                    {displayTotalPatients} patients
                  </span>
                </div>
                <div className="mt-4 h-68">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={patientGrowthData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="growthAreaFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0284C7" stopOpacity={0.18} />
                          <stop offset="95%" stopColor="#0284C7" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} minTickGap={18} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={36} />
                      <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                      <Area type="monotone" dataKey="patients" name="Total Patients" stroke="#0284C7" strokeWidth={2.5} fill="url(#growthAreaFill)" dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">Revenue vs Provider Credits</h3>
                    <p className="text-xs text-[#64748B]">14-day gross collections vs consultation credits</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-medium text-[#475569]">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#C4622D]" />Revenue</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#0F172A]" />Payouts</span>
                  </div>
                </div>
                <div className="mt-4 h-68">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={revenueVsPayoutData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={48} />
                      <Tooltip
                        contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }}
                        formatter={(value: any, name: any) => [`₹${Number(value || 0).toLocaleString('en-IN')}`, name === 'revenue' ? 'Revenue' : 'Payouts']}
                      />
                      <Area type="monotone" dataKey="revenue" stackId="1" stroke="#C4622D" fill="#C4622D" fillOpacity={0.2} strokeWidth={2} />
                      <Area type="monotone" dataKey="payouts" stackId="2" stroke="#0F172A" fill="#0F172A" fillOpacity={0.14} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <h3 className="text-sm font-semibold text-[#0F172A]">Consultation Pipeline</h3>
                <div className="mt-4 divide-y divide-[#F1F5F9] text-sm">
                  <p className="flex justify-between py-2.5"><span className="text-[#475569]">Pending</span><span className="font-semibold text-[#0F172A] tabular-nums">{pendingConsultations}</span></p>
                  <p className="flex justify-between py-2.5"><span className="text-[#475569]">Active Calls</span><span className="font-semibold text-[#0F172A] tabular-nums">{activeVideoCalls}</span></p>
                  <p className="flex justify-between py-2.5"><span className="text-[#475569]">Completed</span><span className="font-semibold text-[#0F172A] tabular-nums">{completedConsultations}</span></p>
                </div>
              </div>
              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <h3 className="text-sm font-semibold text-[#0F172A]">Program Mix</h3>
                <div className="mt-4 divide-y divide-[#F1F5F9] text-sm">
                  {membershipDistributionData.slice(0, 3).map((item) => (
                    <p key={item.name} className="flex justify-between py-2.5">
                      <span className="text-[#475569]">{item.name}</span>
                      <span className="font-semibold text-[#0F172A] tabular-nums">{item.value}</span>
                    </p>
                  ))}
                  {membershipDistributionData.length === 0 && (
                    <p className="py-2.5 text-xs text-[#64748B]">No active program selections yet.</p>
                  )}
                </div>
              </div>
              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <h3 className="text-sm font-semibold text-[#0F172A]">Financial Snapshot</h3>
                <div className="mt-4 divide-y divide-[#F1F5F9] text-sm">
                  <p className="flex justify-between py-2.5"><span className="text-[#475569]">Monthly Revenue</span><span className="font-semibold text-[#0F172A] tabular-nums">₹{Number(monthlyRevenue ?? 0).toLocaleString('en-IN')}</span></p>
                  <p className="flex justify-between py-2.5"><span className="text-[#475569]">Platform Earnings</span><span className="font-semibold text-[#0D9488] tabular-nums">₹{Number(platformEarnings ?? 0).toLocaleString('en-IN')}</span></p>
                  <p className="flex justify-between py-2.5"><span className="text-[#475569]">Pending Payouts</span><span className="font-semibold text-[#C4622D] tabular-nums">₹{Number(pendingPayouts ?? 0).toLocaleString('en-IN')}</span></p>
                </div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-3">
              <div className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-6 shadow-[0_12px_32px_rgba(26,31,54,0.07)] xl:col-span-1">
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase tracking-widest text-[#1A1F36]">Live Operations</h3>
                  <span className="flex items-center gap-2 rounded-full bg-[#5C7A6B]/12 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#5C7A6B]">
                    <span className="h-2 w-2 rounded-full bg-[#5C7A6B]" /> Live
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
                  {liveOperations.map(item => {
                    const Icon = item.icon;
                    return (
                      <div key={item.label} className="flex items-center justify-between rounded-2xl border border-[#1A1F36]/8 bg-[#F5F0EB]/55 p-4">
                        <div className="flex items-center gap-3">
                          <div className={`rounded-xl p-2 ${toneClasses[item.tone]}`}><Icon className="h-4 w-4" /></div>
                          <span className="text-xs font-black uppercase tracking-wider text-[#40516A]">{item.label}</span>
                        </div>
                        <span className="text-xl font-black text-[#1A1F36]">{item.value}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-6 shadow-[0_12px_32px_rgba(26,31,54,0.07)] xl:col-span-2">
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase tracking-widest text-[#1A1F36]">Recent Activity</h3>
                  <span className="text-xs font-bold text-[#8896A4]">Newest first</span>
                </div>
                <div className="max-h-[420px] space-y-4 overflow-y-auto pr-2 custom-scrollbar">
                  {recentActivities.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#1A1F36]/12 bg-[#F5F0EB]/40 p-8 text-center text-sm font-semibold text-[#8896A4]">
                      No recent platform activity yet.
                    </div>
                  ) : recentActivities.map(activity => (
                    <div key={activity.id} className="relative flex gap-4 rounded-2xl border border-[#1A1F36]/8 bg-[#F5F0EB]/35 p-4">
                      <div className={`mt-1 h-3 w-3 shrink-0 rounded-full ${toneClasses[activity.tone].split(' ')[0]}`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-sm font-black text-[#1A1F36]">{activity.title}</p>
                          <p className="text-xs font-bold text-[#8896A4]">{activity.at ? new Date(activity.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'N/A'}</p>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-[#40516A]">{activity.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        ) : activeView === 'placeholder' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="p-6 md:p-8 max-w-[1500px] mx-auto space-y-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#C4622D]">Enterprise Operations</p>
                <h2 className="mt-1 text-3xl font-black text-[#1A1F36]">{placeholderTitles[adminTab] || 'Operations'}</h2>
                <p className="mt-2 max-w-3xl text-sm font-semibold text-[#8896A4]">
                  Premium controls for telemedicine reporting, communication, governance, and platform configuration.
                </p>
              </div>
              {adminTab === 'reports' && (
                <div className="flex flex-wrap gap-2">
                  {['csv', 'excel', 'pdf'].map(format => (
                    <a
                      key={format}
                      href={`/api/admin/reports?format=${format}`}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-xs font-black uppercase tracking-wider text-[#1A1F36] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#C4622D]/35 hover:text-[#C4622D]"
                    >
                      <ArrowDownToLine className="h-4 w-4" />
                      Export {format === 'excel' ? 'Excel' : format.toUpperCase()}
                    </a>
                  ))}
                </div>
              )}
            </div>

            {adminTab === 'platform-settings' ? (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                {settingsGroups.map(group => (
                  <div key={group.title} className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-6 shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                    <div className="mb-5">
                      <h3 className="text-lg font-black text-[#1A1F36]">{group.title}</h3>
                      <p className="mt-1 text-sm font-semibold leading-relaxed text-[#8896A4]">{group.description}</p>
                    </div>
                    <div className="space-y-3">
                      {group.items.map(item => (
                        <div key={item.label} className="rounded-2xl border border-[#1A1F36]/8 bg-[#F5F0EB]/55 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-black text-[#1A1F36]">{item.label}</p>
                              <p className="mt-1 text-xs font-semibold leading-relaxed text-[#8896A4]">{item.helper}</p>
                            </div>
                            <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-black text-[#C4622D] shadow-sm">{item.value}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        if (group.title === 'Commercial Rules') {
                          setCommercialEditForm({
                            consultationFee: String(commercialRules.consultationFee),
                            doctorPayout: String(commercialRules.doctorPayout),
                            dietitianPayout: String(commercialRules.dietitianPayout),
                            fitnessCoachPayout: String(commercialRules.fitnessCoachPayout),
                          });
                          setCommercialMsg(null);
                          setCommercialModalOpen(true);
                        } else {
                          alert(`${group.title} settings are managed from this card. Database-backed settings persistence is ready to connect to a settings table.`);
                        }
                      }}
                      className="mt-5 w-full rounded-xl bg-[#1A1F36] px-4 py-3 text-xs font-black uppercase tracking-wider text-white transition-all hover:-translate-y-0.5 hover:bg-[#11162A]"
                    >
                      Manage {group.title}
                    </button>
                  </div>
                ))}
              </div>
            ) : adminTab === 'reports' ? (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
                {reportCards.map(report => {
                  const Icon = report.icon;
                  return (
                    <div key={report.title} className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                      <div className={`mb-5 inline-flex rounded-2xl p-3 ${toneClasses[report.tone]}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <p className="text-xs font-black uppercase tracking-widest text-[#8896A4]">{report.title}</p>
                      <p className="mt-2 text-3xl font-black text-[#1A1F36]">{report.metric}</p>
                      <p className="mt-3 min-h-12 text-sm font-semibold leading-relaxed text-[#40516A]">{report.detail}</p>
                      <button onClick={() => {
                        if (report.title.includes('Revenue')) openAdminTab('payments');
                        else if (report.title.includes('Consultation')) openAdminTab('appointments');
                        else if (report.title.includes('Doctor')) openAdminTab('provider-wallets');
                        else if (report.title.includes('Membership')) openAdminTab('memberships');
                        else openAdminTab('patients');
                      }} className="mt-5 w-full rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-xs font-black uppercase tracking-wider text-[#1A1F36] transition-all hover:border-[#C4622D]/35 hover:text-[#C4622D]">
                        View Report
                      </button>
                    </div>
                  );
                })}
                <div className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-6 shadow-[0_12px_32px_rgba(26,31,54,0.07)] xl:col-span-3">
                  <h3 className="mb-5 text-sm font-black uppercase tracking-widest text-[#1A1F36]">Revenue and Payout Trend</h3>
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={revenueVsPayoutData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8DED6" />
                        <XAxis dataKey="day" stroke="#8896A4" fontSize={11} />
                        <YAxis stroke="#8896A4" fontSize={11} />
                        <Tooltip contentStyle={{ borderRadius: 14, border: '1px solid #E8DED6' }} />
                        <Area type="monotone" dataKey="revenue" stroke="#1A1F36" fill="#1A1F36" fillOpacity={0.12} />
                        <Area type="monotone" dataKey="payouts" stroke="#C4622D" fill="#C4622D" fillOpacity={0.16} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-6 shadow-[0_12px_32px_rgba(26,31,54,0.07)] xl:col-span-2">
                  <h3 className="mb-5 text-sm font-black uppercase tracking-widest text-[#1A1F36]">Report Coverage</h3>
                  <div className="space-y-3">
                    {['Revenue Report', 'Consultation Report', 'Doctor Performance', 'Membership Report', 'Patient Growth'].map(label => (
                      <div key={label} className="flex items-center justify-between rounded-2xl bg-[#F5F0EB]/60 p-4">
                        <span className="text-sm font-black text-[#40516A]">{label}</span>
                        <span className="rounded-full bg-[#5C7A6B]/12 px-3 py-1 text-xs font-black text-[#5C7A6B]">Ready</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : adminTab === 'notifications' ? (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
                {notificationCards.map(card => {
                  const Icon = card.icon;
                  return (
                    <div key={card.title} className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                      <div className={`mb-4 inline-flex rounded-2xl p-3 ${toneClasses[card.tone]}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="text-lg font-black text-[#1A1F36]">{card.title}</h3>
                      <p className="mt-1 text-xs font-black uppercase tracking-widest text-[#C4622D]">{card.audience}</p>
                      <p className="mt-3 text-sm font-semibold leading-relaxed text-[#40516A]">{card.detail}</p>
                      <button onClick={() => alert(`Compose ${card.title} campaign for ${card.audience}. Fill the campaign builder below and choose a channel to send.`)} className="mt-5 w-full rounded-xl bg-[#1A1F36] px-4 py-3 text-xs font-black uppercase tracking-wider text-white transition-all hover:bg-[#11162A]">
                        Compose
                      </button>
                    </div>
                  );
                })}
                <div className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-6 shadow-[0_12px_32px_rgba(26,31,54,0.07)] xl:col-span-3">
                  <h3 className="text-sm font-black uppercase tracking-widest text-[#1A1F36]">Campaign Builder</h3>
                  <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <input placeholder="Campaign name" className="rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/55 px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-[#C4622D]/20" />
                    <select className="rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/55 px-4 py-3 text-sm font-bold outline-none">
                      <option>Patient-only</option>
                      <option>Doctor-only</option>
                      <option>All users</option>
                    </select>
                    <input placeholder="Subject or push title" className="rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/55 px-4 py-3 text-sm font-bold outline-none md:col-span-2" />
                    <textarea placeholder="Message body" rows={5} className="rounded-xl border border-[#1A1F36]/10 bg-[#F5F0EB]/55 px-4 py-3 text-sm font-bold outline-none md:col-span-2" />
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {['Broadcast Email', 'Push Notification', 'SMS'].map(label => (
                      <button key={label} onClick={() => alert(`${label} queued for review. Connect SMTP/SMS/push credentials in Platform Settings to send live campaigns.`)} className="rounded-xl border border-[#1A1F36]/10 bg-white px-4 py-3 text-xs font-black uppercase tracking-wider text-[#1A1F36] hover:border-[#C4622D]/35 hover:text-[#C4622D]">{label}</button>
                    ))}
                  </div>
                </div>
                <div className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-6 shadow-[0_12px_32px_rgba(26,31,54,0.07)] xl:col-span-2">
                  <h3 className="text-sm font-black uppercase tracking-widest text-[#1A1F36]">Template Library</h3>
                  <div className="mt-5 space-y-3">
                    {['Appointment confirmed', 'Consultation join reminder', 'Payment receipt', 'Plan selection prompt', 'Doctor payout update'].map(template => (
                      <div key={template} className="rounded-2xl bg-[#F5F0EB]/60 p-4 text-sm font-black text-[#40516A]">{template}</div>
                    ))}
                  </div>
                </div>
              </div>
            ) : adminTab === 'audit-logs' ? (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[320px_1fr]">
                <div className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                  <h3 className="text-sm font-black uppercase tracking-widest text-[#1A1F36]">Tracked Events</h3>
                  <div className="mt-5 space-y-3">
                    {['Login', 'Payments', 'Appointments', 'Membership changes', 'Doctor actions', 'Admin actions', 'System settings changes'].map(label => (
                      <div key={label} className="flex items-center justify-between rounded-2xl bg-[#F5F0EB]/60 p-4">
                        <span className="text-sm font-black text-[#40516A]">{label}</span>
                        <span className="h-2 w-2 rounded-full bg-[#C4622D]" />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-5 shadow-[0_12px_32px_rgba(26,31,54,0.07)]">
                  <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className="text-sm font-black uppercase tracking-widest text-[#1A1F36]">Audit Timeline</h3>
                    <span className="rounded-full bg-[#1A1F36]/8 px-3 py-1 text-xs font-black text-[#1A1F36]">Immutable log view</span>
                  </div>
                  <div className="max-h-[620px] overflow-y-auto pr-2 custom-scrollbar">
                    <div className="space-y-3">
                      {auditLogRows.map(row => (
                        <div key={row.id} className="grid grid-cols-1 gap-3 rounded-2xl border border-[#1A1F36]/8 bg-[#F5F0EB]/35 p-4 lg:grid-cols-[0.8fr_1fr_1fr_1.5fr_0.8fr] lg:items-center">
                          <span className={`w-fit rounded-full px-3 py-1 text-xs font-black ${toneClasses[row.tone] || toneClasses.blue}`}>{row.category}</span>
                          <div><p className="text-sm font-black text-[#1A1F36]">{row.event}</p><p className="text-xs font-bold text-[#8896A4]">{row.actor}</p></div>
                          <p className="text-sm font-bold text-[#40516A]">{row.detail}</p>
                          <p className="text-xs font-bold text-[#8896A4] lg:col-span-2">{row.at ? new Date(row.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'N/A'}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-[20px] border border-[#1A1F36]/8 bg-white p-8 shadow-[0_12px_32px_rgba(26,31,54,0.08)]">
                <div className="flex items-start justify-between gap-6">
                  <div>
                    <p className="text-xs font-black uppercase tracking-[0.18em] text-[#C4622D]">Admin Workspace</p>
                    <h3 className="mt-2 text-2xl font-black text-[#1A1F36]">Admin Profile</h3>
                    <p className="mt-2 text-sm font-semibold text-[#8896A4]">{adminUser?.email || 'Admin user'}</p>
                  </div>
                  <div className="rounded-2xl bg-[#F5F0EB] p-4 text-[#C4622D]"><ShieldCheck className="h-8 w-8" /></div>
                </div>
              </div>
            )}
          </motion.div>
        ) : (
          <>
            {!selectedPatient && !activeCall ? (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="p-8 md:p-12 max-w-6xl mx-auto h-full flex flex-col"
              >
                <div className="mb-10">
                  <h2 className="text-4xl font-black text-[#1A1F36] tracking-tight mb-2">Dashboard Overview</h2>
                  <p className="text-[#5C7A6B] font-semibold">Track key metrics and recent platform activity.</p>
                </div>
                
                <motion.div 
                  initial="hidden"
                  animate="show"
                  variants={{
                    hidden: { opacity: 0 },
                    show: {
                      opacity: 1,
                      transition: { staggerChildren: 0.1 }
                    }
                  }}
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12"
                >
                  <motion.div variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl hover:scale-105 transition-transform duration-300 hover:shadow-lg shadow-[0_4px_20px_rgba(26,31,54,0.05)] border border-[#F5F0EB]">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="bg-orange-50 text-orange-500 p-4 rounded-full"><Users className="w-6 h-6"/></div>
                      <h3 className="text-sm font-black text-[#5C7A6B] uppercase tracking-widest">Total Patients</h3>
                    </div>
                    <p className="text-4xl font-black text-[#1A1F36]">{displayTotalPatients}</p>
                  </motion.div>
                  
                  <motion.div variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl hover:scale-105 transition-transform duration-300 hover:shadow-lg shadow-[0_4px_20px_rgba(26,31,54,0.05)] border border-[#F5F0EB]">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="bg-orange-50 text-orange-500 p-4 rounded-full"><Stethoscope className="w-6 h-6"/></div>
                      <h3 className="text-sm font-black text-[#5C7A6B] uppercase tracking-widest">Total Doctors</h3>
                    </div>
                    <p className="text-4xl font-black text-[#1A1F36]">{displayTotalDoctors}</p>
                  </motion.div>

                  <motion.div variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl hover:scale-105 transition-transform duration-300 hover:shadow-lg shadow-[0_4px_20px_rgba(26,31,54,0.05)] border border-[#F5F0EB]">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="bg-orange-50 text-orange-500 p-4 rounded-full"><Wallet className="w-6 h-6"/></div>
                      <h3 className="text-sm font-black text-[#5C7A6B] uppercase tracking-widest">Monthly Revenue</h3>
                    </div>
                    <p className="text-4xl font-black text-[#1A1F36]">₹{Number(monthlyRevenue ?? 0).toLocaleString('en-IN')}</p>
                  </motion.div>

                  <motion.div variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl hover:scale-105 transition-transform duration-300 hover:shadow-lg shadow-[0_4px_20px_rgba(26,31,54,0.05)] border border-[#F5F0EB]">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="bg-orange-50 text-orange-500 p-4 rounded-full"><Activity className="w-6 h-6"/></div>
                      <h3 className="text-sm font-black text-[#5C7A6B] uppercase tracking-widest">Active Plans</h3>
                    </div>
                    <p className="text-4xl font-black text-[#1A1F36]">{plans.length}</p>
                  </motion.div>
                </motion.div>

                <div className="flex-1 flex flex-col items-center justify-center text-slate-400 bg-white/40 rounded-[3rem] border border-white/60 shadow-sm p-10">
                  <div className="w-24 h-24 bg-white rounded-full shadow-lg flex items-center justify-center mb-6 border border-[#F5F0EB]"><Users className="w-12 h-12 text-[#5C7A6B]" /></div>
                  <h2 className="text-2xl font-black text-[#1A1F36] tracking-tight mb-2">Select a member</h2>
                  <p className="text-sm font-medium text-[#5C7A6B]">View detailed health profiles and manage sessions from the left sidebar.</p>
                </div>
              </motion.div>
            ) : !activeCall && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="p-8 md:p-12 max-w-6xl mx-auto">
                
                {/* ── MEMBER HEADER CARD ── */}
                <div className="bg-white/80 backdrop-blur-xl p-10 rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-white/60 mb-10 flex justify-between items-center transition-all hover:shadow-[0_8px_30px_rgba(79,70,229,0.06)]">
                  <div>
                    <h2 className="text-5xl font-black text-slate-900 mb-4 tracking-tighter flex items-center gap-4"><div className="bg-indigo-100 text-indigo-600 p-3 rounded-[1.5rem]"><User className="w-8 h-8"/></div> {selectedPatient?.first_name || selectedPatient?.last_name ? `${selectedPatient.first_name || ''} ${selectedPatient.last_name || ''}`.trim() : 'Anonymous Member'}</h2>
                    <div className="flex flex-wrap gap-5 text-slate-600 font-bold text-sm mt-2 bg-slate-50/80 p-4 rounded-2xl border border-slate-100 inline-flex items-center">
                      <p className="flex items-center gap-2"><span className="text-slate-400">AGE</span> {selectedPatient.age || 'N/A'}</p>
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-300"></div>
                      <p className="flex items-center gap-2"><span className="text-slate-400">DOB</span> {selectedPatient.dob_day}/{selectedPatient.dob_month}/{selectedPatient.dob_year}</p>
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-300"></div>
                      <p className="flex items-center gap-2"><span className="text-slate-400">TEL</span> {selectedPatient.phone_number || 'N/A'}</p>
                    </div>
                    <p className="text-slate-500 font-semibold text-sm mt-5 pl-2 flex items-center gap-2"><HomeIcon className="w-4 h-4 text-slate-400"/> {selectedPatient.address || 'N/A'}</p>
                  </div>
                </div>

                {/* ── APPOINTMENT ALERT ── */}
                <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm mb-10">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.2em] text-[#0D9488]">Lab Report</p>
                      <h3 className="mt-1 text-2xl font-black text-slate-900">Blood test coordination</h3>
                      <p className="mt-2 text-sm font-bold text-slate-500">
                        {selectedLabPreference === 'third_party'
                          ? 'Patient requested doorstep blood sample collection.'
                          : selectedLabPreference === 'upload'
                            ? 'Patient chose to upload their own blood report.'
                            : selectedLabPreference === 'skip'
                              ? 'Patient skipped blood report for now.'
                              : 'No blood report preference recorded.'}
                      </p>
                      <div className="mt-4 grid gap-3 text-sm font-bold text-slate-700 md:grid-cols-2">
                        <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100">
                          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Sample collection address</p>
                          <p className="mt-2 text-sm font-bold text-slate-900">
                            {selectedLabWork.collection_address
                              ? `${selectedLabWork.collection_address}, ${selectedLabWork.collection_city || ''} (PIN: ${selectedLabWork.collection_pincode || ''})`
                              : selectedPatient.address || 'Address not recorded'}
                          </p>
                          <p className="mt-1 text-xs font-semibold text-slate-500">
                            Coordination: Team calls patient directly
                          </p>
                        </div>
                        <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100">
                          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Contact</p>
                          <p className="mt-2">{selectedPatient.phone_number || selectedPatient.phone || 'Phone not recorded'}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
                      {selectedLabReportUrl && (
                        <a href={selectedLabReportUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0D9488]/10 px-5 py-3 text-xs font-black text-[#0D9488] border border-[#0D9488]/20">
                          <FileText className="w-4 h-4" /> View Report
                        </a>
                      )}
                      <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-xs font-black text-white shadow-sm hover:bg-slate-800">
                        <ArrowDownToLine className="w-4 h-4" />
                        {labReportUploading ? 'Uploading...' : selectedLabReportUrl ? 'Replace Report' : 'Upload Report'}
                        <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" disabled={labReportUploading} onChange={handleAdminLabReportUpload} />
                      </label>
                    </div>
                  </div>
                </div>

                {(selectedPatient.booking_date || selectedPatient.booking_time) && (
                  <div className="bg-gradient-to-r from-amber-50 to-white border border-amber-200/60 p-8 rounded-[2.5rem] shadow-sm mb-10 flex items-center justify-between relative overflow-hidden group hover:shadow-md transition-all">
                    <div className="absolute top-0 left-0 w-3 h-full bg-gradient-to-b from-amber-400 to-orange-500"></div>
                    <div>
                      <h3 className="text-amber-950 font-black text-2xl flex items-center gap-3 mb-2"><Clock className="w-7 h-7 text-amber-500"/> Scheduled Consultation</h3>
                      <p className="text-base font-bold text-amber-700/80">Member is waiting for this time slot.</p>
                    </div>
                    <div className="text-right bg-white px-8 py-5 rounded-3xl shadow-sm border border-amber-100 group-hover:scale-105 transition-transform">
                      <p className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-500 to-orange-600">{selectedPatient.booking_time}</p>
                      <p className="text-amber-800 font-black mt-1 uppercase tracking-widest text-xs">{selectedPatient.booking_date}</p>
                    </div>
                  </div>
                )}

                {/* ── CARE TEAM ASSIGNMENT PANEL ── */}
                <div className="bg-white/80 backdrop-blur-xl border border-indigo-100 p-10 rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.03)] mb-10">
                  <h3 className="text-indigo-900 font-black text-2xl flex items-center gap-3 mb-6"><Users className="w-8 h-8 text-indigo-500 bg-indigo-50 p-1.5 rounded-xl"/> Assigned Care Team</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Doctor Dropdown */}
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-400 uppercase tracking-widest block flex items-center gap-1.5">
                        <Stethoscope className="w-4 h-4 text-slate-400"/> Doctor (Physician)
                      </label>
                      <select
                        value={currentAssignment?.doctor_id || ''}
                        onChange={(e) => handleUpdateAssignment('doctor', e.target.value)}
                        disabled={updatingAssignment || assignmentLoading}
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                      >
                        <option value="">Not Assigned</option>
                        {allStaff.filter(s => s.role === 'doctor').map(doc => (
                          <option key={doc.id} value={doc.id}>
                            Dr. {doc.first_name} {doc.last_name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Dietitian Dropdown */}
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-400 uppercase tracking-widest block flex items-center gap-1.5">
                        <Apple className="w-4 h-4 text-slate-400"/> Dietitian Specialist
                      </label>
                      <select
                        value={currentAssignment?.dietitian_id || ''}
                        onChange={(e) => handleUpdateAssignment('dietitian', e.target.value)}
                        disabled={updatingAssignment || assignmentLoading}
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                      >
                        <option value="">Not Assigned</option>
                        {allStaff.filter(s => s.role === 'dietitian').map(diet => (
                          <option key={diet.id} value={diet.id}>
                            {diet.first_name} {diet.last_name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Trainer Dropdown */}
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-400 uppercase tracking-widest block flex items-center gap-1.5">
                        <Dumbbell className="w-4 h-4 text-slate-400"/> Fitness Coach
                      </label>
                      <select
                        value={currentAssignment?.trainer_id || ''}
                        onChange={(e) => handleUpdateAssignment('trainer', e.target.value)}
                        disabled={updatingAssignment || assignmentLoading}
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                      >
                        <option value="">Not Assigned</option>
                        {allStaff.filter(s => s.role === 'trainer').map(train => (
                          <option key={train.id} value={train.id}>
                            {train.first_name} {train.last_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {(assignmentLoading || updatingAssignment) && (
                    <p className="text-xs font-bold text-indigo-500 mt-4 animate-pulse">Syncing assignments with database...</p>
                  )}
                </div>

                {/* ── DOCTOR PRESCRIPTION PANEL ── */}
                <div className="bg-white/80 backdrop-blur-xl border border-indigo-100 p-10 rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.03)] mb-10">
                  <h3 className="text-indigo-900 font-black text-2xl flex items-center gap-3 mb-8"><Stethoscope className="w-8 h-8 text-indigo-500 bg-indigo-50 p-1.5 rounded-xl"/> Prescribe Medication</h3>
                  {selectedPatient.prescription_type ? (
                    <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 text-emerald-900 p-6 rounded-[2rem] font-black flex items-center gap-4 text-xl shadow-sm">
                      <div className="bg-emerald-500 text-white p-2 rounded-full"><CheckCircle2 className="w-6 h-6"/></div> Order placed successfully for <span className="underline decoration-emerald-300 underline-offset-4">{selectedPatient.prescription_type.toUpperCase()} MEDICINE</span>
                    </div>
                  ) : (
                    <div className="flex gap-6">
                      <button onClick={() => handlePrescription('INJECTABLE')} disabled={prescribeLoading} className="flex-1 bg-white hover:bg-indigo-50 border-2 border-slate-100 hover:border-indigo-400 text-indigo-900 font-black py-6 rounded-[2rem] transition-all hover:-translate-y-1 hover:shadow-lg flex flex-col items-center justify-center gap-4 group">
                        <div className="bg-indigo-100 text-indigo-600 p-4 rounded-full group-hover:scale-110 transition-transform"><Syringe className="w-8 h-8"/></div>
                        <span className="text-lg">Injectable Medicine</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* ── STATS GRID ── */}
                <div className="grid grid-cols-4 gap-6 mb-10">
                  <div className="bg-white p-8 rounded-[2.5rem] shadow-[0_4px_20px_rgb(0,0,0,0.03)] border border-slate-100 hover:-translate-y-1 transition-transform">
                    <p className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-2"><Scale className="w-4 h-4"/> Current Weight</p>
                    <p className="text-4xl font-black text-slate-800">{selectedPatient.weight_kg} <span className="text-xl text-slate-400 font-bold">kg</span></p>
                  </div>
                  <div className="bg-white p-8 rounded-[2.5rem] shadow-[0_4px_20px_rgb(0,0,0,0.03)] border border-slate-100 hover:-translate-y-1 transition-transform relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-50 rounded-bl-full -z-10"></div>
                    <p className="text-xs font-black text-indigo-400 uppercase tracking-widest flex items-center gap-2 mb-2"><Target className="w-4 h-4"/> Goal Weight</p>
                    <p className="text-4xl font-black text-indigo-600">{selectedPatient.goal_weight_kg} <span className="text-xl text-indigo-400/60 font-bold">kg</span></p>
                  </div>
                  <div className="bg-white p-8 rounded-[2.5rem] shadow-[0_4px_20px_rgb(0,0,0,0.03)] border border-slate-100 hover:-translate-y-1 transition-transform">
                    <p className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-2"><Activity className="w-4 h-4"/> Height</p>
                    <p className="text-4xl font-black text-slate-800">{selectedPatient.height_cm} <span className="text-xl text-slate-400 font-bold">cm</span></p>
                  </div>
                  <div className="bg-white p-8 rounded-[2.5rem] shadow-[0_4px_20px_rgb(0,0,0,0.03)] border border-slate-100 hover:-translate-y-1 transition-transform">
                    <p className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-2"><User className="w-4 h-4"/> Gender</p>
                    <p className="text-3xl font-black text-slate-800 capitalize mt-1">{selectedPatient.medical_history?.gender}</p>
                  </div>
                </div>

                {/* ── SESSION MONITOR ── */}
                <div className="mb-10">
                  <h3 className="text-2xl font-black text-[#1A1F36] mb-6 flex items-center gap-3"><Video className="w-6 h-6 text-indigo-600"/> Live Session Monitor</h3>
                  <SessionMonitor memberId={selectedPatient.id} />
                </div>

                {/* ── GRAPH SECTION ── */}
                <div className="bg-white rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 p-10 mb-10">
                  <h3 className="text-2xl font-black text-slate-900 mb-8 flex items-center gap-3"><Activity className="w-8 h-8 text-indigo-500 bg-indigo-50 p-1.5 rounded-xl"/> Weight Loss Track</h3>
                  <div className="h-[350px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={patientLogs} margin={{ top: 20, right: 20, bottom: 5, left: 0 }}>
                        <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 13, fontWeight: 600 }} dy={15} />
                        <YAxis domain={['dataMin - 5', 'dataMax + 5']} axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 13, fontWeight: 600 }} dx={-15} />
                        <Tooltip cursor={{ stroke: '#e2e8f0', strokeWidth: 2, strokeDasharray: '4 4' }} contentStyle={{ borderRadius: '20px', border: 'none', boxShadow: '0 20px 40px -10px rgb(0 0 0 / 0.15)', padding: '16px' }} labelStyle={{ fontWeight: '900', color: '#0f172a', marginBottom: '8px' }} />
                        <Line type="monotone" dataKey="weight" stroke="url(#colorUvAdmin)" strokeWidth={5} dot={{ r: 7, fill: '#4f46e5', strokeWidth: 4, stroke: '#fff' }} activeDot={{ r: 10, strokeWidth: 0, fill: '#4f46e5' }} />
                        <defs>
                          <linearGradient id="colorUvAdmin" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#818cf8" />
                            <stop offset="100%" stopColor="#4f46e5" />
                          </linearGradient>
                        </defs>
                        {selectedPatient.goal_weight_kg && (
                          <ReferenceLine 
                            y={parseFloat(selectedPatient.goal_weight_kg)} 
                            stroke="#10B981" 
                            strokeDasharray="8 8" 
                            strokeWidth={2}
                            label={{ position: 'top', value: 'Target Goal', fill: '#10B981', fontSize: 13, fontWeight: '900' }} 
                          />
                        )}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* ── DIET & FITNESS DATA ── */}
                {hasDietFitnessData && (
                  <div className="bg-white rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 overflow-hidden mb-10">
                    <div className="bg-slate-900 px-10 py-6 flex items-center justify-between">
                      <h3 className="text-xl font-black text-white flex items-center gap-3"><Apple className="w-6 h-6 text-amber-400"/> Diet & Fitness Preferences</h3>
                      <div className="flex gap-2">
                        <div className="w-3 h-3 rounded-full bg-slate-700"></div>
                        <div className="w-3 h-3 rounded-full bg-slate-700"></div>
                        <div className="w-3 h-3 rounded-full bg-slate-700"></div>
                      </div>
                    </div>
                    <div className="p-10 grid grid-cols-2 gap-x-12 gap-y-8">
                      {hasLocalFood && (
                        <div className="col-span-1">
                          <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2"><Apple className="w-4 h-4"/> Local Food Consumed</p>
                          <p className="font-bold text-slate-800 text-lg bg-slate-50 p-6 rounded-3xl border border-slate-100 whitespace-pre-wrap leading-relaxed shadow-inner">{selectedPatient.local_food}</p>
                        </div>
                      )}
                      {hasWorkoutPref && (
                        <div className="col-span-1">
                          <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2"><Dumbbell className="w-4 h-4"/> Workout Preference</p>
                          <div className="font-black text-slate-800 text-xl bg-slate-50 p-6 rounded-3xl border border-slate-100 flex items-center gap-5 shadow-inner">
                            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                              {selectedPatient.workout_preference === 'home' ? <HomeIcon className="w-8 h-8 text-emerald-500"/> : <Dumbbell className="w-8 h-8 text-emerald-500"/>}
                            </div>
                            <span className="capitalize">{selectedPatient.workout_preference} Workout</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ── MEDICAL HISTORY ── */}
                <div className="bg-white rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 overflow-hidden mb-10">
                  <div className="bg-gradient-to-r from-indigo-900 to-slate-900 px-10 py-6">
                    <h3 className="text-xl font-black text-white flex items-center gap-3"><FileText className="w-6 h-6 text-indigo-400"/> Full Medical Profile</h3>
                  </div>
                  <div className="p-10 grid grid-cols-2 gap-x-12 gap-y-10">
                    
                    {/* Column 1 */}
                    <div className="space-y-8">
                      <div>
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2"><Activity className="w-4 h-4"/> Blood Pressure</p>
                        <p className="font-black text-slate-800 text-lg bg-slate-50 p-4 rounded-2xl border border-slate-100 shadow-inner">{selectedPatient.medical_history?.vitals?.bp || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2"><Activity className="w-4 h-4"/> Resting Heart Rate</p>
                        <p className="font-black text-slate-800 text-lg bg-slate-50 p-4 rounded-2xl border border-slate-100 shadow-inner">{selectedPatient.medical_history?.vitals?.hr || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Tried Weight Program Before?</p>
                        <p className="font-black text-slate-800 text-lg bg-slate-50 p-4 rounded-2xl border border-slate-100 shadow-inner">{selectedPatient.tried_weight_program ? 'Yes' : 'No'}</p>
                      </div>
                      {selectedPatient.extra_medical_info && (
                        <div>
                          <p className="text-xs font-black text-rose-400 uppercase tracking-widest mb-2 flex items-center gap-2"><AlertCircle className="w-4 h-4"/> Extra Medical Info</p>
                          <p className="font-bold text-rose-900 bg-rose-50 p-5 rounded-2xl border border-rose-200 leading-relaxed shadow-sm">{selectedPatient.extra_medical_info}</p>
                        </div>
                      )}
                    </div>

                    {/* Column 2 */}
                    <div className="space-y-8">
                      <div>
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2"><Pill className="w-4 h-4"/> Prior Medications</p>
                        <p className="font-black text-slate-800 text-lg bg-slate-50 p-4 rounded-2xl border border-slate-100 shadow-inner capitalize">{selectedPatient.medical_history?.medication_history?.type === 'none' ? 'None' : (selectedPatient.medical_history?.medication_history?.type || 'N/A')}</p>
                      </div>
                      {selectedPatient.medical_history?.medication_history?.type !== 'none' && selectedPatient.medical_history?.medication_history?.details && (
                        <div>
                          <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Medication Details</p>
                          <p className="font-bold text-indigo-900 bg-indigo-50 p-5 rounded-2xl border border-indigo-200 leading-relaxed shadow-sm">{selectedPatient.medical_history?.medication_history?.details}</p>
                        </div>
                      )}
                      <div>
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Takes Prescription Meds?</p>
                        <p className={`font-black text-lg p-4 rounded-2xl border inline-flex items-center gap-3 shadow-sm ${selectedPatient.medical_history?.takes_prescription_meds ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-slate-50 border-slate-100 text-slate-800 shadow-inner'}`}>
                          {selectedPatient.medical_history?.takes_prescription_meds ? <CheckCircle2 className="w-5 h-5 text-amber-500"/> : null} 
                          {selectedPatient.medical_history?.takes_prescription_meds ? 'Yes' : 'No'}
                        </p>
                      </div>
                    </div>

                    {/* ── HEALTH CONDITIONS 2 DISPLAY ── */}
                    {selectedPatient.health_conditions_two && selectedPatient.health_conditions_two.length > 0 && (
                      <div className="col-span-2 border-t border-slate-100 pt-8 mt-2">
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-5 flex items-center gap-2"><Activity className="w-4 h-4"/> Other Health Conditions</p>
                        <div className="flex flex-wrap gap-3">
                          {selectedPatient.health_conditions_two.map((condition: string, i: number) => (
                            <span key={i} className="bg-slate-100 text-slate-700 px-5 py-2.5 rounded-xl text-sm font-bold border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-colors cursor-default shadow-sm">
                              {condition}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* ── GLP-1 IMAGE UPLOAD DISPLAY ── */}
                    {selectedPatient.glp1_image_url && (
                      <div className="col-span-2 border-t border-slate-100 pt-8 mt-2">
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-5 flex items-center gap-2"><FileText className="w-4 h-4"/> GLP-1 Medication Document</p>
                        <a href={selectedPatient.glp1_image_url} target="_blank" rel="noopener noreferrer" className="inline-block relative group">
                          <img 
                            src={selectedPatient.glp1_image_url} 
                            alt="GLP-1 Medication" 
                            className="max-w-md rounded-3xl shadow-md border-4 border-slate-100 group-hover:border-indigo-200 transition-all duration-300" 
                          />
                          <div className="absolute inset-0 bg-indigo-900/0 group-hover:bg-indigo-900/10 transition-colors rounded-3xl flex items-center justify-center">
                            <span className="bg-white text-indigo-600 font-bold py-2 px-4 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity shadow-lg transform translate-y-2 group-hover:translate-y-0">View Full Size</span>
                          </div>
                        </a>
                      </div>
                    )}
                  </div>
                </div>

              </motion.div>
            )}
          </>
        )}
      </motion.div>

      {/* ── COMMERCIAL RULES MODAL ── */}
      {commercialModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 md:p-8 shadow-2xl border border-slate-100 space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <Wallet className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-900 leading-tight">Manage Commercial Rules</h3>
                  <p className="text-xs font-semibold text-slate-400">Consultation fee, doctor payout & commission</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCommercialModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {commercialMsg && (
              <div className={"p-4 rounded-2xl text-xs font-bold flex items-center gap-2.5 " + (commercialMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200')}>
                {commercialMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{commercialMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleSaveCommercialRules} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    Consultation Fee (Rs)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={commercialEditForm.consultationFee}
                      onChange={(e) => setCommercialEditForm({ ...commercialEditForm, consultationFee: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-8 pr-4 py-2.5 text-sm font-bold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">Amount charged to patient at booking</p>
                </div>

                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    Doctor Payout (Rs)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={commercialEditForm.doctorPayout}
                      onChange={(e) => setCommercialEditForm({ ...commercialEditForm, doctorPayout: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-8 pr-4 py-2.5 text-sm font-bold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">Credited to doctor upon consultation</p>
                </div>
              </div>

              {/* Live Margin Calculation Preview */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                  <span>Platform Commission per Consultation:</span>
                  <span className={"text-sm font-black " + (
                    (Number(commercialEditForm.consultationFee) - Number(commercialEditForm.doctorPayout)) >= 0
                      ? 'text-emerald-600'
                      : 'text-rose-600'
                  )}>
                    ₹{Math.max(0, (Number(commercialEditForm.consultationFee) || 0) - (Number(commercialEditForm.doctorPayout) || 0))}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Patient pays ₹{commercialEditForm.consultationFee || 0} → Doctor receives ₹{commercialEditForm.doctorPayout || 0} → Platform retains remaining balance.
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-3">Care Team Session Payouts</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Dietitian Session (Rs)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={commercialEditForm.dietitianPayout}
                        onChange={(e) => setCommercialEditForm({ ...commercialEditForm, dietitianPayout: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-7 pr-3 py-2 text-xs font-bold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Fitness Coach Session (Rs)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={commercialEditForm.fitnessCoachPayout}
                        onChange={(e) => setCommercialEditForm({ ...commercialEditForm, fitnessCoachPayout: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-7 pr-3 py-2 text-xs font-bold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setCommercialModalOpen(false)}
                  className="flex-1 py-3 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={commercialSubmitting}
                  className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20 transition-all active:scale-95"
                >
                  {commercialSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-white" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      Save & Apply
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── NEW PROVIDER / STAFF CREDENTIALS MODAL ── */}
      {createdCredentialsModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 md:p-8 shadow-2xl border border-slate-100 space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-900 leading-tight">Account Created!</h3>
                  <p className="text-xs font-semibold text-slate-400 capitalize">{createdCredentialsModal.role} Access Profile</p>
                </div>
              </div>
              <button
                onClick={() => setCreatedCredentialsModal({ isOpen: false, name: '', email: '', password: '', role: '' })}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-800 font-medium leading-relaxed flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Please copy and share these credentials with <strong className="font-bold text-amber-900">{createdCredentialsModal.name}</strong> immediately so they can log in.
              </span>
            </div>

            <div className="space-y-3.5 bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Full Name</span>
                <p className="text-sm font-bold text-slate-800">{createdCredentialsModal.name}</p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Email Address</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(createdCredentialsModal.email);
                      setCopiedField('email');
                      setTimeout(() => setCopiedField(null), 2000);
                    }}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                  >
                    {copiedField === 'email' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedField === 'email' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="text-sm font-mono font-bold text-slate-900 bg-white px-3 py-2 rounded-xl border border-slate-200 mt-1">
                  {createdCredentialsModal.email}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Temporary Password</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(createdCredentialsModal.password);
                      setCopiedField('password');
                      setTimeout(() => setCopiedField(null), 2000);
                    }}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                  >
                    {copiedField === 'password' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedField === 'password' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="text-sm font-mono font-black text-indigo-700 bg-white px-3 py-2 rounded-xl border border-slate-200 mt-1">
                  {createdCredentialsModal.password}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const credsText = `8liv Clinician Credentials:\nRole: ${createdCredentialsModal.role}\nName: ${createdCredentialsModal.name}\nEmail: ${createdCredentialsModal.email}\nPassword: ${createdCredentialsModal.password}\nLogin at: ${window.location.origin}/login`;
                  navigator.clipboard.writeText(credsText);
                  setCopiedField('all');
                  setTimeout(() => setCopiedField(null), 2000);
                }}
                className="w-full py-3.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20 transition-all active:scale-95"
              >
                {copiedField === 'all' ? (
                  <>
                    <Check className="w-4 h-4 text-white" />
                    Copied All Credentials!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy All Credentials
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setCreatedCredentialsModal({ isOpen: false, name: '', email: '', password: '', role: '' })}
                className="w-full py-3 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminDashboard() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F0EB]" />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
