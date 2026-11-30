import { useState, useEffect } from 'react'
import {
  Plus,
  RefreshCw,
  Copy,
  CheckCircle2,
  ExternalLink,
  ArrowRight,
  ArrowLeft,
  Calendar,
  Clock,
  AlertCircle,
  HelpCircle,
  HardHat,
  FileText,
  Briefcase,
  Check,
  Loader2,
  MessageSquare,
} from 'lucide-react'
import { LanguageSwitcher } from '../common/LanguageSwitcher'
import { useLanguage } from '../../context/useLanguage'
import { getApiBaseUrl } from '../../config/api'

export function ContractorDashboard({ onCreateNew, onReopenAgreement, onBack }) {
  const { activeLanguage, t } = useLanguage()

  const [agreements, setAgreements] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [copiedId, setCopiedId] = useState(null)

  // Fetch all agreement sessions from SQLite
  const loadAgreements = async (showLoadingState = true) => {
    if (showLoadingState) setIsLoading(true)
    setError(null)
    try {
      const API_BASE = getApiBaseUrl()
      const res = await fetch(`${API_BASE}/api/sessions`)
      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`)
      }
      const data = await res.json()
      setAgreements(Array.isArray(data) ? data : [])
    } catch (err) {
      console.error('Error fetching agreements:', err)
      setError(
        t('contractorDashboard.loadError') ||
        'Could not load saved agreements. Please check that the server is running.'
      )
    } finally {
      if (showLoadingState) setIsLoading(false)
    }
  }

  useEffect(() => {
    let ignore = false
    const fetchAgreements = async (isInitial = false) => {
      try {
        const API_BASE = getApiBaseUrl()
        const res = await fetch(`${API_BASE}/api/sessions`)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        if (!ignore) {
          setAgreements(Array.isArray(data) ? data : [])
          if (isInitial) setIsLoading(false)
        }
      } catch (err) {
        if (!ignore && isInitial) {
          console.error('Initial fetch error:', err)
          setError(
            t('contractorDashboard.loadError') ||
            'Could not load saved agreements. Please check that the server is running.'
          )
          setIsLoading(false)
        }
      }
    }

    fetchAgreements(true)
    const interval = setInterval(() => {
      fetchAgreements(false)
    }, 4000)

    return () => {
      ignore = true
      clearInterval(interval)
    }
  }, [t])

  // Copy shareable worker link to clipboard
  const handleCopyLink = (session, e) => {
    e.stopPropagation()
    const url = session.shareable_url || `${window.location.origin}/?session=${session.session_id}`
    navigator.clipboard.writeText(url)
    setCopiedId(session.session_id)
    setTimeout(() => {
      setCopiedId((current) => (current === session.session_id ? null : current))
    }, 2500)
  }

  // Format date nicely
  const formatDate = (isoString) => {
    if (!isoString) return ''
    try {
      const d = new Date(isoString)
      return d.toLocaleDateString(activeLanguage === 'te' ? 'te-IN' : activeLanguage === 'hi' ? 'hi-IN' : 'en-IN', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return isoString
    }
  }

  // Format overtime display
  const formatOvertime = (amount, unit) => {
    if (unit === 'hourly') {
      return `₹${amount || 0} / hr`
    }
    if (unit === 'fixed') {
      return `₹${amount || 0} fixed`
    }
    if (unit === 'undecided') {
      return 'Undecided (unresolved)'
    }
    if (unit === 'unconfirmed') {
      return `₹${amount || 0} (unconfirmed)`
    }
    return `₹${amount || 0}`
  }

  // Helper for status badge
  const renderStatusBadge = (session) => {
    const status = session.status
    const isMutuallyConfirmed = session.is_mutually_confirmed

    if (isMutuallyConfirmed || status === 'understood') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
          <span>{t('contractorDashboard.statusConfirmed') || 'Mutually Confirmed'}</span>
        </span>
      )
    }

    const hasPendingQuestion =
      status === 'question_received' ||
      status === 'question' ||
      (session.latest_response?.response_type === 'question' && !session.latest_response?.contractor_reply)

    if (hasPendingQuestion) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
          <HelpCircle className="w-3.5 h-3.5 text-[#2563EB]" />
          <span>{t('contractorDashboard.statusQuestionPending') || 'Worker Asked Question (Pending)'}</span>
        </span>
      )
    }

    if (status === 'contractor_replied') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F5F3FF] text-[#6D28D9] border border-[#DDD6FE]">
          <Clock className="w-3.5 h-3.5 text-[#7C3AED]" />
          <span>{t('contractorDashboard.statusContractorReplied') || 'Contractor Replied'}</span>
        </span>
      )
    }

    if (status === 'changes_requested') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]">
          <AlertCircle className="w-3.5 h-3.5 text-[#DC2626]" />
          <span>{t('contractorDashboard.statusChanges') || 'Changes Requested'}</span>
        </span>
      )
    }

    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
        <Clock className="w-3.5 h-3.5 text-[#D97706]" />
        <span>{t('contractorDashboard.statusAwaiting') || 'Awaiting Worker Review'}</span>
      </span>
    )
  }

  const confirmedCount = agreements.filter((a) => a.is_mutually_confirmed || a.status === 'understood').length
  const pendingCount = agreements.filter(
    (a) =>
      a.status === 'awaiting_worker_response' ||
      a.status === 'question_received' ||
      a.status === 'question' ||
      a.status === 'contractor_replied' ||
      a.status === 'changes_requested'
  ).length

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1E1916]">
      {/* Top Navigation Bar */}
      <header className="border-b border-[#EADBCC] bg-[#F8F4E9]/80 backdrop-blur-xs sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs sm:text-sm font-medium text-[#6B635B] hover:text-[#1F1A17] hover:bg-[#EFE8DC] transition-colors cursor-pointer"
                title={t('contractorDashboard.backToOnboarding') || 'Switch Role'}
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">{t('contractorDashboard.backToOnboarding') || 'Switch Role'}</span>
              </button>
            )}

            <div className="flex items-center gap-2">
              <span className="text-lg sm:text-xl font-bold tracking-tight text-[#E75D2E]">
                KaamClear
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F5EDE3] text-[#7A3E2C] border border-[#E7DFD4]">
                <HardHat className="w-3 h-3 text-[#E75D2E]" />
                <span>{t('common.contractor') || 'Contractor'}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E75D2E] hover:bg-[#D25023] text-white text-xs sm:text-sm font-semibold shadow-xs hover:shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{(t('contractorDashboard.newAgreementBtn') || 'Create New Agreement').replace(/^\+\s*/, '')}</span>
            </button>

            <LanguageSwitcher />
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Header Title & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[#EADBCC]">
          <div>
            <h1 className="font-editorial text-2xl sm:text-3xl lg:text-4xl text-[#1E1916] tracking-tight">
              {t('contractorDashboard.title') || 'My Agreements'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#736B63]">
              {t('contractorDashboard.subtitle') ||
                'View, reopen, and manage verbal work agreements with your workers.'}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => loadAgreements(true)}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#EADBCC] hover:bg-[#F8F4E9] text-xs font-semibold text-[#5A4F46] cursor-pointer transition-colors shadow-2xs disabled:opacity-60"
              title={t('contractorDashboard.refreshBtn') || 'Refresh'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{t('contractorDashboard.refreshBtn') || 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Metrics Row (when agreements exist) */}
        {!isLoading && agreements.length > 0 && (
          <div className="grid grid-cols-3 gap-3 sm:gap-4 my-6">
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EADBCC] shadow-2xs">
              <span className="block text-[11px] sm:text-xs text-[#8A8177] font-medium uppercase tracking-wider">
                {t('contractorDashboard.totalAgreements') || 'Total Agreements'}
              </span>
              <span className="text-xl sm:text-2xl font-bold text-[#1E1916] mt-1 block">
                {agreements.length}
              </span>
            </div>

            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EADBCC] shadow-2xs">
              <span className="block text-[11px] sm:text-xs text-[#16A34A] font-medium uppercase tracking-wider">
                {t('contractorDashboard.confirmedCount') || 'Mutually Confirmed'}
              </span>
              <span className="text-xl sm:text-2xl font-bold text-[#15803D] mt-1 block">
                {confirmedCount}
              </span>
            </div>

            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EADBCC] shadow-2xs">
              <span className="block text-[11px] sm:text-xs text-[#D97706] font-medium uppercase tracking-wider">
                {t('contractorDashboard.pendingCount') || 'Awaiting Review'}
              </span>
              <span className="text-xl sm:text-2xl font-bold text-[#B45309] mt-1 block">
                {pendingCount}
              </span>
            </div>
          </div>
        )}

        {/* Error Notification */}
        {error && (
          <div className="my-6 p-4 rounded-2xl bg-[#FFF6F3] border border-[#FAD7CC] text-[#9A3515] flex items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0 text-[#E75D2E]" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => loadAgreements(true)}
              className="px-3 py-1.5 rounded-lg bg-[#E75D2E] text-white font-medium text-xs cursor-pointer hover:bg-[#D25023]"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading State */}
        {isLoading && (
          <div className="py-20 flex flex-col items-center justify-center text-center">
            <Loader2 className="w-8 h-8 text-[#E75D2E] animate-spin mb-3" />
            <p className="text-xs sm:text-sm text-[#736B63] font-medium">
              {t('contractorDashboard.loadingAgreements') || 'Loading agreements from SQLite...'}
            </p>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !error && agreements.length === 0 && (
          <div className="my-10 p-8 sm:p-14 rounded-3xl bg-[#F8F4E9]/60 border border-[#EADBCC] text-center max-w-xl mx-auto flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-[#FFF0EB] border border-[#FAD7CC] text-[#E75D2E] flex items-center justify-center mb-4">
              <FileText className="w-7 h-7" />
            </div>
            <h3 className="font-editorial text-xl sm:text-2xl font-normal text-[#1E1916]">
              {t('contractorDashboard.emptyTitle') || 'No agreements created yet'}
            </h3>
            <p className="mt-2 text-xs sm:text-sm text-[#736B63] leading-relaxed max-w-md">
              {t('contractorDashboard.emptySubtitle') ||
                'Create your first voice or structured work agreement to share with workers.'}
            </p>
            <button
              type="button"
              onClick={onCreateNew}
              className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#E75D2E] hover:bg-[#D25023] text-white text-sm font-semibold shadow-sm hover:shadow-md transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('contractorDashboard.createFirstBtn') || 'Create First Agreement'}</span>
            </button>
          </div>
        )}

        {/* Agreement Cards Grid */}
        {!isLoading && agreements.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 my-6">
            {agreements.map((session) => (
              <div
                key={session.session_id}
                className="bg-white rounded-2xl border border-[#EADBCC] hover:border-[#D5C2AF] hover:shadow-md transition-all duration-200 p-5 sm:p-6 flex flex-col justify-between"
              >
                <div>
                  {/* Top Header: Status & Meta */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-[#F2ECE3]">
                    <div className="flex items-center gap-2">
                      {renderStatusBadge(session)}
                      <span className="px-2 py-0.5 rounded-md bg-[#F5EDE3] text-[#7A3E2C] font-semibold text-[11px]">
                        v{session.agreement_version}
                      </span>
                    </div>

                    <span className="text-[11px] text-[#8C8379] font-medium flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-[#A89F93]" />
                      {formatDate(session.created_at)}
                    </span>
                  </div>

                  {/* Scope of Work */}
                  <div className="pt-3">
                    <h3 className="text-base sm:text-lg font-bold text-[#1E1916] flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-[#E75D2E] shrink-0" />
                      <span>{session.scope_of_work || 'General Construction'}</span>
                    </h3>
                  </div>

                  {/* Agreement Terms Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 my-3.5 p-3 rounded-xl bg-[#FAF8F5] border border-[#EFEAE2]">
                    {/* Wage */}
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#8C8379] tracking-wider block">
                        {t('contractorDashboard.wageLabel') || 'Daily Wage'}
                      </span>
                      <span className="text-sm font-bold text-[#1E1916] mt-0.5 block">
                        ₹{session.daily_wage ?? '—'}
                      </span>
                    </div>

                    {/* Hours */}
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#8C8379] tracking-wider block">
                        {t('contractorDashboard.hoursLabel') || 'Hours'}
                      </span>
                      <span className="text-sm font-bold text-[#1E1916] mt-0.5 block">
                        {session.working_hours ?? '—'}h
                      </span>
                    </div>

                    {/* Overtime */}
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#8C8379] tracking-wider block">
                        {t('contractorDashboard.overtimeLabel') || 'Overtime'}
                      </span>
                      <span className={`text-xs font-semibold mt-0.5 block ${session.is_overtime_unresolved ? 'text-[#D97706]' : 'text-[#1E1916]'}`}>
                        {formatOvertime(session.overtime, session.overtime_unit)}
                      </span>
                    </div>

                    {/* Payment */}
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#8C8379] tracking-wider block">
                        {t('contractorDashboard.paymentLabel') || 'Payment'}
                      </span>
                      <span className="text-xs font-medium text-[#1E1916] mt-0.5 block truncate" title={session.payment_schedule || ''}>
                        {session.payment_schedule || '—'}
                      </span>
                    </div>
                  </div>

                  {/* Transcript snippet if available */}
                  {session.transcript && (
                    <div className="text-[11px] text-[#736B63] italic line-clamp-2 px-1 mb-3">
                      &ldquo;{session.transcript}&rdquo;
                    </div>
                  )}

                  {/* Worker question/note preview if present */}
                  {session.latest_response?.message && (
                    <div className="p-2.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1E40AF] my-2">
                      <div className="flex items-center justify-between font-bold text-[10px] uppercase tracking-wider mb-1">
                        <span className="flex items-center gap-1">
                          <MessageSquare className="w-3 h-3 text-[#2563EB]" />
                          {session.latest_response.response_type === 'question'
                            ? (session.latest_response.contractor_reply ? 'Question Answered' : 'Worker Question (Needs Reply)')
                            : 'Worker Note'}
                        </span>
                        {!session.latest_response.contractor_reply && session.latest_response.response_type === 'question' && (
                          <span className="px-1.5 py-0.5 rounded bg-[#DBEAFE] text-[#1D4ED8] font-bold text-[9px]">
                            ACTION NEEDED
                          </span>
                        )}
                      </div>
                      <p className="italic text-[#1E3A8A]">&ldquo;{session.latest_response.message}&rdquo;</p>
                      {session.latest_response.translated_text && session.latest_response.translated_text !== session.latest_response.message && (
                        <p className="text-[11px] text-[#3B82F6] mt-0.5">
                          {session.latest_response.translated_text}
                        </p>
                      )}
                      {session.latest_response.contractor_reply && (
                        <div className="mt-2 pt-2 border-t border-[#BFDBFE]/60 text-[11px] text-[#4338CA]">
                          <span className="font-semibold block text-[10px] uppercase text-[#4F46E5]">Your Reply:</span>
                          <p className="italic text-[#3730A3]">&ldquo;{session.latest_response.contractor_reply}&rdquo;</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Card Action Buttons */}
                <div className="pt-3 border-t border-[#F2ECE3] flex items-center justify-between gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => onReopenAgreement(session)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E75D2E] hover:bg-[#D25023] text-white text-xs font-semibold cursor-pointer transition-colors shadow-2xs"
                  >
                    <span>{t('contractorDashboard.reopenBtn') || 'Reopen Agreement'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => handleCopyLink(session, e)}
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer border ${
                        copiedId === session.session_id
                          ? 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]'
                          : 'bg-[#F8F4E9] text-[#5A4F46] border-[#EADBCC] hover:bg-[#EFE8DC]'
                      }`}
                      title="Copy Worker Link"
                    >
                      {copiedId === session.session_id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                          <span className="font-semibold">{t('contractorDashboard.copiedNotice') || 'Copied!'}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">{t('contractorDashboard.copyLinkBtn') || 'Copy Link'}</span>
                        </>
                      )}
                    </button>

                    <a
                      href={session.shareable_url || `/?session=${session.session_id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-[#F8F4E9] text-[#5A4F46] border border-[#EADBCC] hover:bg-[#EFE8DC] transition-colors cursor-pointer"
                      title="Open Worker Link in new tab"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
