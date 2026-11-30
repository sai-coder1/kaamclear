import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Mic,
  Volume2,
  HardHat,
  User,
  ArrowRightLeft,
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  Languages,
  Calendar,
  IndianRupee,
  Briefcase,
  Edit3,
  Clock,
  AlertCircle,
  HelpCircle,
  RefreshCw,
  Send,
  Loader2,
  MessageSquare,
  ExternalLink,
  Check,
  X,
  Play,
  Pause,
} from 'lucide-react'
import { KaamClearLogo } from '../common/KaamClearLogo'
import { LanguageSwitcher } from '../common/LanguageSwitcher'
import { useLanguage } from '../../context/useLanguage'
import { getApiBaseUrl } from '../../config/api'
import { formatApiErrorMessage } from '../../utils/apiError'

export function AgreementSessionPreview({
  onRestartOnboarding,
  onBackToAgreements,
  onEditAgreement,
  onOpenWorkerReview,
  agreement,
}) {
  const {
    userRole,
    setUserRole,
    participantLanguages,
    setParticipantLanguage,
    supportedLanguages,
    t,
  } = useLanguage()

  const sessionId = agreement?.session_id || agreement?.sessionId

  // Live session and conversation states (Requirement 1 & 5)
  const [sessionData, setSessionData] = useState(() => agreement || {})
  const [conversationList, setConversationList] = useState(() => agreement?.responses || [])
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState(null)

  // Current view perspective ('contractor' | 'worker')
  const [currentPerspective, setCurrentPerspective] = useState(() => userRole || 'contractor')

  // Contractor reply form state (Requirement 2)
  const [contractorReplyText, setContractorReplyText] = useState('')
  const [isSubmittingReply, setIsSubmittingReply] = useState(false)
  const [replyStatus, setReplyStatus] = useState(null)
  const [replyError, setReplyError] = useState(null)

  // Audio playback state
  const [playingAudioId, setPlayingAudioId] = useState(null)
  const activeAudioPlayerRef = useRef(null)

  // Term Revision / Proposed Changes Modal state (Requirement 2)
  const [isProposeModalOpen, setIsProposeModalOpen] = useState(false)
  const [editTerms, setEditTerms] = useState(() => ({
    dailyWage: agreement?.daily_wage ?? agreement?.dailyWage ?? 750,
    workingHours: agreement?.working_hours ?? agreement?.workingHours ?? 8,
    overtime: agreement?.overtime ?? 100,
    overtimeUnit: agreement?.overtime_unit ?? agreement?.overtimeUnit ?? 'hourly',
    paymentSchedule: agreement?.payment_schedule ?? agreement?.paymentSchedule ?? 'Every Saturday',
    scopeOfWork: agreement?.scope_of_work ?? agreement?.scopeOfWork ?? 'Masonry',
  }))
  const [isPublishingTerms, setIsPublishingTerms] = useState(false)
  const [publishError, setPublishError] = useState(null)
  const [publishSuccess, setPublishSuccess] = useState(null)

  // Determine whether current user is contractor
  const isContractor =
    userRole === 'contractor' ||
    Boolean(onBackToAgreements && userRole !== 'worker')

  // Participant languages
  const contractorLang = participantLanguages.contractor || sessionData.contractor_language || 'te'
  const workerLang = participantLanguages.worker || sessionData.worker_language || 'hi'

  const contractorLangMeta = supportedLanguages.find((l) => l.code === contractorLang) || supportedLanguages[0]
  const workerLangMeta = supportedLanguages.find((l) => l.code === workerLang) || supportedLanguages[1]

  // Synchronize live session data and conversation list from backend (Requirement 1 & 5)
  const fetchLatestData = useCallback(async (isSilent = true) => {
    if (!sessionId) return
    if (!isSilent) {
      setIsRefreshing(true)
      setRefreshError(null)
    }

    try {
      const API_BASE = getApiBaseUrl()
      const [sessRes, respRes] = await Promise.all([
        fetch(`${API_BASE}/api/sessions/${sessionId}`),
        fetch(`${API_BASE}/api/sessions/${sessionId}/responses`),
      ])

      if (sessRes.ok) {
        const sJson = await sessRes.json()
        setSessionData(sJson)
        // Also update proposed terms form baseline if not currently editing
        if (!isProposeModalOpen) {
          setEditTerms({
            dailyWage: sJson.daily_wage ?? 750,
            workingHours: sJson.working_hours ?? 8,
            overtime: sJson.overtime ?? 100,
            overtimeUnit: sJson.overtime_unit || 'hourly',
            paymentSchedule: sJson.payment_schedule || 'Every Saturday',
            scopeOfWork: sJson.scope_of_work || 'Masonry',
          })
        }
      }

      if (respRes.ok) {
        const rJson = await respRes.json()
        setConversationList(rJson.responses || [])
      }
    } catch (err) {
      console.warn('Failed to refresh session conversation:', err)
      if (!isSilent) setRefreshError('Could not update live data. Check backend connection.')
    } finally {
      if (!isSilent) setIsRefreshing(false)
    }
  }, [sessionId, isProposeModalOpen])

  // Polling: auto-refresh every 3.5 seconds to synchronize worker and contractor screens
  useEffect(() => {
    let isMounted = true
    const timer = setTimeout(() => {
      if (isMounted) fetchLatestData(true)
    }, 0)
    const interval = setInterval(() => {
      if (isMounted) fetchLatestData(true)
    }, 3500)

    return () => {
      isMounted = false
      clearTimeout(timer)
      clearInterval(interval)
      if (activeAudioPlayerRef.current) {
        activeAudioPlayerRef.current.pause()
      }
    }
  }, [fetchLatestData])

  // Switch perspective between contractor and worker views
  const togglePerspective = () => {
    const next = currentPerspective === 'contractor' ? 'worker' : 'contractor'
    setCurrentPerspective(next)
    setUserRole(next)
  }

  // Audio playback handler
  const playVoiceAudio = (audioBase64, id) => {
    if (playingAudioId === id && activeAudioPlayerRef.current) {
      activeAudioPlayerRef.current.pause()
      setPlayingAudioId(null)
      return
    }

    try {
      if (activeAudioPlayerRef.current) {
        activeAudioPlayerRef.current.pause()
      }
      const audio = new Audio(`data:audio/wav;base64,${audioBase64}`)
      activeAudioPlayerRef.current = audio
      setPlayingAudioId(id)

      audio.onended = () => setPlayingAudioId(null)
      audio.onerror = () => setPlayingAudioId(null)
      audio.play().catch(() => setPlayingAudioId(null))
    } catch (e) {
      console.warn('Audio playback failed:', e)
      setPlayingAudioId(null)
    }
  }

  // Contractor submit reply to worker question (Requirement 2)
  const handleSendReply = async (targetResponseId) => {
    if (!contractorReplyText.trim() || !sessionId) return
    setIsSubmittingReply(true)
    setReplyError(null)
    setReplyStatus(null)

    try {
      const API_BASE = getApiBaseUrl()
      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: contractorReplyText.trim(),
          responseId: targetResponseId || null,
          targetLanguage: sessionData.worker_language || workerLang || 'hi',
          contractorLanguage: sessionData.contractor_language || contractorLang || 'te',
        }),
      })

      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(formatApiErrorMessage(errJson, res.status))
      }

      setContractorReplyText('')
      setReplyStatus(t('session.contractorReplySuccess') || 'Reply sent to worker with voice synthesis!')
      // Immediately refetch conversation
      await fetchLatestData(true)
    } catch (err) {
      console.error('Contractor reply failed:', err)
      setReplyError(err.message || 'Failed to send reply.')
    } finally {
      setIsSubmittingReply(false)
    }
  }

  // Contractor propose changed terms (Requirement 2)
  const handlePublishTerms = async (e) => {
    if (e) e.preventDefault()
    if (!sessionId) return
    setIsPublishingTerms(true)
    setPublishError(null)
    setPublishSuccess(null)

    try {
      const API_BASE = getApiBaseUrl()
      const payload = {
        dailyWage: Number(editTerms.dailyWage),
        workingHours: Number(editTerms.workingHours),
        overtime: Number(editTerms.overtime),
        overtimeUnit: editTerms.overtimeUnit,
        paymentSchedule: editTerms.paymentSchedule,
        scopeOfWork: editTerms.scopeOfWork,
      }

      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(formatApiErrorMessage(errJson, res.status))
      }

      const updatedData = await res.json()
      setSessionData(updatedData)
      setPublishSuccess(`Terms published as Version ${updatedData.agreement_version}! Awaiting worker confirmation.`)
      setTimeout(() => {
        setIsProposeModalOpen(false)
        setPublishSuccess(null)
      }, 1500)
      await fetchLatestData(true)
    } catch (err) {
      console.error('Publish terms error:', err)
      setPublishError(err.message || 'Failed to update agreement terms.')
    } finally {
      setIsPublishingTerms(false)
    }
  }

  // Active terms derived from live session data
  const wageVal = sessionData.daily_wage ?? sessionData.dailyWage
  const hoursVal = sessionData.working_hours ?? sessionData.workingHours
  const otVal = sessionData.overtime
  const otUnit = sessionData.overtime_unit ?? sessionData.overtimeUnit ?? 'hourly'
  const isOtUnresolved =
    sessionData.is_overtime_unresolved ||
    otUnit === 'undecided' ||
    otUnit === 'unconfirmed'

  const activeWage = wageVal ? `₹${wageVal} / day` : t('session.dailyWageValue')
  const activeHours = hoursVal ? `${hoursVal} hrs/day` : '8 hrs/day'
  const activeOvertime = otVal
    ? otUnit === 'fixed'
      ? `₹${otVal} (Fixed total)`
      : isOtUnresolved
      ? 'Not yet decided (Unresolved)'
      : `₹${otVal} / hr`
    : 'Not yet decided (Unresolved)'
  const activePayment = sessionData.payment_schedule || sessionData.paymentSchedule || t('session.payoutFrequencyValue')
  const activeScope = sessionData.scope_of_work || sessionData.scopeOfWork || t('session.workTypeValue')
  const agreementVersion = sessionData.agreement_version || 1
  const sessionStatus = sessionData.status || 'awaiting_worker_response'
  const isMutuallyConfirmed = sessionData.is_mutually_confirmed || false

  // Identify any unanswered worker question
  const pendingQuestion = conversationList.find(
    (item) => item.response_type === 'question' && !item.contractor_reply && !item.is_stale
  )

  // Format timestamp helper
  const formatTimestamp = (isoString) => {
    if (!isoString) return ''
    try {
      const d = new Date(isoString)
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    } catch {
      return isoString
    }
  }

  // Helper for dynamic session status badge
  const renderSessionStatusBadge = () => {
    if (isMutuallyConfirmed || sessionStatus === 'understood') {
      return (
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0] flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
          <span>{t('contractorDashboard.statusConfirmed') || 'Mutually Confirmed'}</span>
        </span>
      )
    }
    if (pendingQuestion || sessionStatus === 'question_received' || sessionStatus === 'question') {
      return (
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#DBEAFE] text-[#1E40AF] border border-[#BFDBFE] flex items-center gap-1 animate-pulse">
          <HelpCircle className="w-3.5 h-3.5 text-[#2563EB]" />
          <span>{t('contractorDashboard.statusQuestionPending') || 'Worker Asked Question (Pending)'}</span>
        </span>
      )
    }
    if (sessionStatus === 'contractor_replied') {
      return (
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#E0E7FF] text-[#3730A3] border border-[#C7D2FE] flex items-center gap-1">
          <MessageSquare className="w-3.5 h-3.5 text-[#4F46E5]" />
          <span>{t('contractorDashboard.statusContractorReplied') || 'Contractor Replied (Awaiting Confirmation)'}</span>
        </span>
      )
    }
    if (sessionStatus === 'changes_requested') {
      return (
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5 text-[#DC2626]" />
          <span>{t('contractorDashboard.statusChanges') || 'Changes Requested'}</span>
        </span>
      )
    }
    return (
      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] flex items-center gap-1">
        <Clock className="w-3.5 h-3.5 text-[#D97706]" />
        <span>{t('contractorDashboard.statusAwaiting') || 'Awaiting Worker Review'}</span>
      </span>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#26211E] flex flex-col">
      {/* Top Navigation Bar with Back to Agreements, Live Sync, and Language Switcher */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#EBE3D7] px-4 sm:px-8 py-3 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-3 sm:gap-4">
          {/* Back to Agreements Button for Contractors (Requirement 3) */}
          {onBackToAgreements && isContractor && (
            <button
              type="button"
              onClick={onBackToAgreements}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#DED5CA] bg-white hover:bg-[#F8F4EE] text-xs sm:text-sm font-semibold text-[#1F1A17] transition-colors cursor-pointer shadow-2xs"
              title={t('contractorDashboard.backToAgreements') || 'Back to Agreements'}
            >
              <ArrowLeft className="w-4 h-4 text-[#E75D2E]" />
              <span>{t('contractorDashboard.backToAgreements') || 'Back to Agreements'}</span>
            </button>
          )}

          <KaamClearLogo variant="dark" size="small" />

          {/* Role & Version Tag */}
          <div className="hidden sm:flex items-center gap-2 pl-4 border-l border-[#E2DAD0]">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#F5EDE3] text-[#7A6A5C]">
              {userRole === 'contractor' ? t('common.contractor') : t('common.worker')}
            </span>
            <span className="text-xs font-semibold text-[#8A8177]">
              {t('session.activeAgreement') || 'Active Work Agreement'}
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#FAF5EE] text-[#7A3E2C] border border-[#EADBCC]">
              v{agreementVersion}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Manual Refresh Button (Requirement 3) */}
          <button
            type="button"
            onClick={() => fetchLatestData(false)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#DED5CA] bg-white hover:bg-[#F8F4EE] text-xs font-medium text-[#5E554D] transition-colors cursor-pointer"
            title="Refresh latest agreement data and conversation"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#E75D2E] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden md:inline">{t('session.refreshBtn') || 'Refresh'}</span>
          </button>

          {refreshError && (
            <span className="text-xs text-red-600 hidden sm:inline">{refreshError}</span>
          )}

          {/* Edit in Voice Studio */}
          {isContractor && onEditAgreement && (
            <button
              type="button"
              onClick={onEditAgreement}
              className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#DED5CA] bg-white hover:bg-[#F8F4EE] text-xs font-medium text-[#5E554D] transition-colors cursor-pointer"
              title="Edit in Voice Studio"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#E75D2E]" />
              <span>Voice Studio</span>
            </button>
          )}

          {/* Propose Changes Button for Contractor (Requirement 2) */}
          {isContractor && (
            <button
              type="button"
              onClick={() => setIsProposeModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E75D2E]/40 bg-[#FDF0EB] hover:bg-[#FCE3DA] text-xs font-semibold text-[#E75D2E] transition-colors cursor-pointer shadow-2xs"
              title="Propose modifications to agreement terms"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{t('session.proposeChangesBtn') || 'Propose Changed Terms'}</span>
            </button>
          )}

          {/* Open Worker Review Button (Requirement 3) */}
          {onOpenWorkerReview && (
            <button
              type="button"
              onClick={onOpenWorkerReview}
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-semibold text-[#1E40AF] transition-colors cursor-pointer shadow-2xs"
              title="Open worker review screen"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{t('session.openWorkerReview') || 'Worker Review Screen'}</span>
            </button>
          )}

          {/* Language Switcher */}
          <div className="flex items-center gap-1.5">
            <LanguageSwitcher />
          </div>

          {/* Restart Onboarding Button */}
          <button
            type="button"
            onClick={onRestartOnboarding}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#DED5CA] bg-white hover:bg-[#F8F4EE] text-xs font-medium text-[#5E554D] transition-colors cursor-pointer"
            title="Return to Onboarding steps"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t('session.restartFlow')}</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Content */}
      <main className="flex-1 max-w-6xl mx-auto w-full p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8">
        {/* Top Header Card: Title, Status Badge, Perspective Switcher */}
        <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E9E1D6] shadow-xs">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#FDF0EB] text-[#E75D2E] flex items-center justify-center shrink-0 mt-0.5">
                <Languages className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-semibold text-[#1F1A17]">
                    {t('session.title') || 'Active Work Agreement'}
                  </h2>
                  {renderSessionStatusBadge()}
                  <span className="text-xs text-[#8A8177]">
                    (Version {agreementVersion})
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#736B63] mt-1 max-w-2xl leading-relaxed">
                  {t('session.independentLanguagesNotice') ||
                    'Independent Language Architecture Active: Each participant uses their own language. Voice input is automatically translated between Contractor and Worker.'}
                </p>
              </div>
            </div>

            {/* View Switching Controls (Requirement 3) */}
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <div className="inline-flex p-1 rounded-xl bg-[#F4EFEA] border border-[#E6DDD3]">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPerspective('contractor')
                    setUserRole('contractor')
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    currentPerspective === 'contractor'
                      ? 'bg-white text-[#E75D2E] shadow-2xs'
                      : 'text-[#6B6157] hover:text-[#1F1A17]'
                  }`}
                >
                  <HardHat className="w-3.5 h-3.5" />
                  <span>{t('session.viewAsContractor') || 'Contractor View'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPerspective('worker')
                    setUserRole('worker')
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    currentPerspective === 'worker'
                      ? 'bg-white text-[#E75D2E] shadow-2xs'
                      : 'text-[#6B6157] hover:text-[#1F1A17]'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>{t('session.viewAsWorker') || 'Worker View'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={togglePerspective}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F7F2EC] hover:bg-[#EFE8DF] text-xs font-medium text-[#403831] border border-[#E2DAD0] transition-colors cursor-pointer"
                title="Switch active perspective"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 text-[#E75D2E]" />
                <span className="hidden sm:inline">{t('session.switchActiveView')}</span>
              </button>
            </div>
          </div>

          {/* Quick Notice when viewing in worker perspective */}
          {currentPerspective === 'worker' && onOpenWorkerReview && (
            <div className="mt-4 pt-3 border-t border-[#F2ECE3] flex items-center justify-between gap-3 flex-wrap">
              <span className="text-xs text-[#7A3E2C] font-medium">
                Viewing as Worker ({workerLangMeta.nativeName}). To test interactive confirmation and voice questions:
              </span>
              <button
                type="button"
                onClick={onOpenWorkerReview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer shadow-2xs transition-colors"
              >
                <span>{t('session.openWorkerReview') || 'Open Worker Review Screen'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>

        {/* SECTION 1: Clarifications & Conversation Thread (Requirement 1 & 2) */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#EAE2D8] shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-[#F0EBE3] flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-editorial text-xl sm:text-2xl text-[#1E1916]">
                  {t('session.conversationHeading') || 'Clarifications & Conversation History'}
                </h3>
                <p className="text-xs text-[#787068]">
                  Live synchronized worker questions and contractor responses with speech synthesis.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FAF5EE] text-[#7A6A5C] border border-[#EADBCC]">
                {conversationList.length} {conversationList.length === 1 ? 'Message' : 'Messages'}
              </span>
            </div>
          </div>

          {/* Feedback banners */}
          {replyStatus && (
            <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] flex items-center justify-between">
              <span className="font-semibold">{replyStatus}</span>
              <button type="button" onClick={() => setReplyStatus(null)} className="text-[#15803D] hover:opacity-75">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {replyError && (
            <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] flex items-center justify-between">
              <span className="font-semibold">{replyError}</span>
              <button type="button" onClick={() => setReplyError(null)} className="text-[#B91C1C] hover:opacity-75">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Pending Question Alert & Interactive Reply Form (Requirement 2) */}
          {pendingQuestion && (
            <div className="p-5 rounded-2xl bg-[#EFF6FF] border border-[#93C5FD] space-y-3.5 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#1E40AF]">
                  <HelpCircle className="w-4 h-4 text-[#2563EB]" />
                  <span>{t('session.pendingQuestionAlert') || 'Pending Worker Question – Response Required'}</span>
                </div>
                <span className="text-[11px] font-mono text-[#3B82F6]">
                  {formatTimestamp(pendingQuestion.created_at)}
                </span>
              </div>

              {/* Worker Question Text */}
              <div className="p-3.5 rounded-xl bg-white border border-[#BFDBFE] space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#1E40AF] block">
                  Worker Asked ({workerLangMeta.nativeName}):
                </span>
                <p className="text-sm font-medium text-[#1E3A8A]">
                  &ldquo;{pendingQuestion.message}&rdquo;
                </p>
                {pendingQuestion.translated_message && pendingQuestion.translated_message !== pendingQuestion.message && (
                  <p className="text-xs text-[#475569] italic pt-1 border-t border-[#E2E8F0]">
                    Translated for Contractor ({contractorLangMeta.nativeName}): &ldquo;{pendingQuestion.translated_message}&rdquo;
                  </p>
                )}
              </div>

              {/* Contractor Reply Box (Interactive for Contractor) */}
              <div className="pt-1">
                <label className="block text-xs font-semibold text-[#1E40AF] mb-1.5">
                  Submit Clarification to Worker:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <textarea
                    rows={2}
                    value={contractorReplyText}
                    onChange={(e) => setContractorReplyText(e.target.value)}
                    placeholder={t('session.replyBoxPlaceholder') || 'Type your clarification or reply to the worker...'}
                    className="flex-1 p-3 rounded-xl border border-[#93C5FD] bg-white text-xs sm:text-sm text-[#1E1916] placeholder:text-[#94A3B8] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={() => handleSendReply(pendingQuestion.id)}
                    disabled={isSubmittingReply || !contractorReplyText.trim()}
                    className="self-end sm:self-stretch px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors shrink-0"
                  >
                    {isSubmittingReply ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{t('session.sendReplyBtn') || 'Send Reply'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Conversation Messages Stream */}
          <div className="space-y-4 pt-1">
            {conversationList.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-[#FAF8F5] border border-dashed border-[#E5DDD2] space-y-2">
                <MessageSquare className="w-6 h-6 text-[#A89F93] mx-auto" />
                <p className="text-xs sm:text-sm text-[#787068] max-w-md mx-auto">
                  {t('session.noConversationNotice') ||
                    'No questions or change requests submitted yet. The worker has been provided with the agreement link.'}
                </p>
              </div>
            ) : (
              conversationList.map((item) => (
                <div
                  key={item.id}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all space-y-3.5 ${
                    item.is_stale
                      ? 'bg-[#F9F9F8] border-[#E8E5E0] opacity-75'
                      : item.response_type === 'question'
                      ? 'bg-white border-[#BFDBFE]'
                      : item.response_type === 'request_changes'
                      ? 'bg-white border-[#FECACA]'
                      : 'bg-white border-[#BBF7D0]'
                  }`}
                >
                  {/* Exchange Header */}
                  <div className="flex items-center justify-between pb-2.5 border-b border-[#F2ECE3] flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-[#FAF5EE] text-[#7A3E2C] flex items-center justify-center">
                        <User className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-[#1E1916]">
                        Worker ({workerLangMeta.nativeName})
                      </span>
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#FAF5EE] text-[#7A6A5C] border border-[#EADBCC]">
                        v{item.agreement_version}
                      </span>
                      {item.is_stale && (
                        <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#6B7280]">
                          Superseded
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#8C8379] font-mono">
                      {formatTimestamp(item.created_at)}
                    </span>
                  </div>

                  {/* Worker Message Box */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                      <span>
                        {item.response_type === 'question'
                          ? 'Question / Inquiry'
                          : item.response_type === 'request_changes'
                          ? 'Requested Changes'
                          : 'Agreement Confirmation'}
                      </span>
                      {item.audio_base64 && (
                        <button
                          type="button"
                          onClick={() => playVoiceAudio(item.audio_base64, `worker_${item.id}`)}
                          className="inline-flex items-center gap-1 text-[#E75D2E] hover:underline cursor-pointer"
                        >
                          {playingAudioId === `worker_${item.id}` ? (
                            <Pause className="w-3 h-3" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                          <span>Play Audio</span>
                        </button>
                      )}
                    </div>

                    <p className="text-sm text-[#1E1916] font-medium bg-[#FAF8F5] p-3 rounded-xl border border-[#EFEAE2]">
                      &ldquo;{item.message || (item.response_type === 'understood' ? 'Worker accepted all terms.' : 'Worker responded.')}&rdquo;
                    </p>

                    {item.translated_message && item.translated_message !== item.message && (
                      <p className="text-xs text-[#524B45] italic px-1">
                        Translated for Contractor ({contractorLangMeta.nativeName}): &ldquo;{item.translated_message}&rdquo;
                      </p>
                    )}

                    {item.selected_terms && item.selected_terms.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        <span className="text-[10px] font-semibold uppercase text-[#787068]">Terms affected:</span>
                        {item.selected_terms.map((tKey) => (
                          <span
                            key={tKey}
                            className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-[#FEE2E2] text-[#B91C1C]"
                          >
                            {tKey}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Contractor Reply (if already replied) */}
                  {item.contractor_reply && (
                    <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] space-y-2 mt-2">
                      <div className="flex items-center justify-between text-xs font-bold text-[#15803D]">
                        <div className="flex items-center gap-1.5">
                          <HardHat className="w-3.5 h-3.5 text-[#16A34A]" />
                          <span>Contractor Clarification ({contractorLangMeta.nativeName})</span>
                        </div>
                        {item.contractor_reply_at && (
                          <span className="text-[10px] font-mono text-[#16A34A]">
                            {formatTimestamp(item.contractor_reply_at)}
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm font-semibold text-[#14532D]">
                        &ldquo;{item.contractor_reply}&rdquo;
                      </p>

                      {item.contractor_reply_translated && item.contractor_reply_translated !== item.contractor_reply && (
                        <p className="text-[11px] text-[#4D7C0F] italic">
                          Translated for Worker ({workerLangMeta.nativeName}): &ldquo;{item.contractor_reply_translated}&rdquo;
                        </p>
                      )}

                      {item.contractor_reply_audio_base64 && (
                        <button
                          type="button"
                          onClick={() => playVoiceAudio(item.contractor_reply_audio_base64, `reply_${item.id}`)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold cursor-pointer shadow-2xs transition-colors"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>
                            {playingAudioId === `reply_${item.id}` ? 'Playing Reply Audio...' : 'Listen to Voice Reply'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* SECTION 2: Dual Participant Language Display (Contractor & Worker Panels) */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Participant 1: Contractor Card */}
          <div
            className={`rounded-3xl p-6 sm:p-7 border transition-all ${
              currentPerspective === 'contractor'
                ? 'bg-white border-[#E75D2E] shadow-sm ring-1 ring-[#E75D2E]/15'
                : 'bg-white/80 border-[#E8E0D5]'
            }`}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#F0EAE1]">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#F4ECE3] text-[#E75D2E] flex items-center justify-center">
                  <HardHat className="w-5 h-5 stroke-[2]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-base sm:text-lg text-[#1F1A17]">
                      {t('step2.roles.contractor.title')}
                    </h3>
                    {currentPerspective === 'contractor' && (
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#E75D2E] text-white">
                        Active View
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#7B7269]">
                    {contractorLangMeta.nativeName} ({contractorLangMeta.name})
                  </p>
                </div>
              </div>

              {/* Contractor Language Switcher */}
              <div className="text-right">
                <span className="block text-[11px] text-[#8C8379] mb-1 font-medium">
                  {t('session.contractorLangLabel')}
                </span>
                <LanguageSwitcher
                  currentLanguage={contractorLang}
                  onSelectLanguage={(code) => setParticipantLanguage('contractor', code)}
                />
              </div>
            </div>

            {/* Contractor Speech Text */}
            <div className="mt-5 space-y-3">
              <div className="bg-[#FAF7F2] rounded-2xl p-4 border border-[#ECE4DA]">
                <div className="flex items-center justify-between text-xs font-semibold text-[#8C8176] mb-1.5">
                  <span className="flex items-center gap-1.5 text-[#E75D2E]">
                    <Mic className="w-3.5 h-3.5" />
                    <span>Contractor Speech ({contractorLangMeta.nativeName})</span>
                  </span>
                  <span className="text-[11px] bg-white px-2 py-0.5 rounded-full border border-[#E6DDD2]">
                    Source Audio
                  </span>
                </div>
                <p className="text-sm font-medium text-[#221C18] italic leading-relaxed">
                  &ldquo;{sessionData.transcript || `Daily wage ₹${wageVal}, ${hoursVal} hours, ${activePayment}`}&rdquo;
                </p>
              </div>
            </div>
          </div>

          {/* Participant 2: Worker Card */}
          <div
            className={`rounded-3xl p-6 sm:p-7 border transition-all ${
              currentPerspective === 'worker'
                ? 'bg-white border-[#E75D2E] shadow-sm ring-1 ring-[#E75D2E]/15'
                : 'bg-white/80 border-[#E8E0D5]'
            }`}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#F0EAE1]">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#F4ECE3] text-[#2D2825] flex items-center justify-center">
                  <User className="w-5 h-5 stroke-[2]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-base sm:text-lg text-[#1F1A17]">
                      {t('step2.roles.worker.title')}
                    </h3>
                    {currentPerspective === 'worker' && (
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#E75D2E] text-white">
                        Active View
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#7B7269]">
                    {workerLangMeta.nativeName} ({workerLangMeta.name})
                  </p>
                </div>
              </div>

              {/* Worker Language Switcher */}
              <div className="text-right">
                <span className="block text-[11px] text-[#8C8379] mb-1 font-medium">
                  {t('session.workerLangLabel')}
                </span>
                <LanguageSwitcher
                  currentLanguage={workerLang}
                  onSelectLanguage={(code) => setParticipantLanguage('worker', code)}
                />
              </div>
            </div>

            {/* Worker Translation & Speech Text */}
            <div className="mt-5 space-y-3">
              <div className="bg-[#F8F5EE] rounded-2xl p-4 border border-[#EBE3D7]">
                <div className="flex items-center justify-between text-xs font-semibold text-[#8C8176] mb-1.5">
                  <span className="flex items-center gap-1.5 text-[#4D6B53]">
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Translated for Worker ({workerLangMeta.nativeName})</span>
                  </span>
                  <span className="text-[11px] bg-white px-2 py-0.5 rounded-full border border-[#E6DDD2]">
                    Synthesized
                  </span>
                </div>
                <p className="text-sm text-[#423C36] leading-relaxed">
                  &ldquo;{sessionData.translated_text || sessionData.translatedText || sessionData.transcript || `दैनिक मजदूरी ₹${wageVal}, ${hoursVal} घंटे, ${activePayment}`}&rdquo;
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: Structured Agreement Terms Card */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#EAE2D8] shadow-xs">
          <div className="flex items-center justify-between pb-6 border-b border-[#F0EBE3] flex-wrap gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-editorial text-2xl sm:text-3xl text-[#1E1916]">
                  {t('session.agreementTerms')}
                </h3>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#FAF5EE] text-[#7A3E2C] border border-[#EADBCC]">
                  Version {agreementVersion}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#787068] mt-1">
                Extracted transparently via voice consensus and recorded securely.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {isContractor && (
                <button
                  type="button"
                  onClick={() => setIsProposeModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E75D2E] hover:bg-[#D25023] text-white text-xs font-semibold cursor-pointer shadow-2xs transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Propose Term Changes</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Scope */}
            <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#ECE5DC]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7E756C] mb-1.5">
                <Briefcase className="w-4 h-4 text-[#E75D2E]" />
                <span>{t('session.workType')}</span>
              </div>
              <p className="font-medium text-sm sm:text-base text-[#1E1916]">
                {activeScope}
              </p>
            </div>

            {/* Daily Wage */}
            <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#ECE5DC]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7E756C] mb-1.5">
                <IndianRupee className="w-4 h-4 text-[#E75D2E]" />
                <span>{t('session.dailyWage')}</span>
              </div>
              <p className="font-medium text-sm sm:text-base text-[#1E1916]">
                {activeWage}
              </p>
              <span className={`text-[11px] block mt-0.5 ${isOtUnresolved ? 'text-[#D97706] font-semibold' : 'text-[#8C8379]'}`}>
                Overtime: {activeOvertime}
              </span>
            </div>

            {/* Shift Duration */}
            <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#ECE5DC]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7E756C] mb-1.5">
                <Calendar className="w-4 h-4 text-[#E75D2E]" />
                <span>Shift Duration</span>
              </div>
              <p className="font-medium text-sm sm:text-base text-[#1E1916]">
                {activeHours}
              </p>
            </div>

            {/* Payout Schedule */}
            <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#ECE5DC]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7E756C] mb-1.5">
                <Calendar className="w-4 h-4 text-[#E75D2E]" />
                <span>{t('session.payoutFrequency')}</span>
              </div>
              <p className="font-medium text-sm sm:text-base text-[#1E1916]">
                {activePayment}
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Propose Term Changes Modal (Requirement 2) */}
      {isProposeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-xl border border-[#EADBCC] space-y-5 animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-[#F2ECE3]">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-[#E75D2E]" />
                <h3 className="font-bold text-lg text-[#1E1916]">
                  Propose Changed Terms (Publish v{agreementVersion + 1})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsProposeModalOpen(false)}
                className="p-1 rounded-full text-[#8C8379] hover:bg-[#F4ECE3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#787068]">
              Publishing revised terms will increment the agreement version, notify the worker to review, and reset the status to awaiting confirmation.
            </p>

            {publishError && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {publishError}
              </div>
            )}

            {publishSuccess && (
              <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D]">
                {publishSuccess}
              </div>
            )}

            <form onSubmit={handlePublishTerms} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Wage */}
                <div>
                  <label className="block text-xs font-bold text-[#4B433B] mb-1">
                    Daily Wage (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editTerms.dailyWage}
                    onChange={(e) => setEditTerms({ ...editTerms, dailyWage: e.target.value })}
                    required
                    className="w-full p-2.5 rounded-xl border border-[#D5C8BA] bg-[#FAF8F5] text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#E75D2E]"
                  />
                </div>

                {/* Hours */}
                <div>
                  <label className="block text-xs font-bold text-[#4B433B] mb-1">
                    Hours / day
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="24"
                    value={editTerms.workingHours}
                    onChange={(e) => setEditTerms({ ...editTerms, workingHours: e.target.value })}
                    required
                    className="w-full p-2.5 rounded-xl border border-[#D5C8BA] bg-[#FAF8F5] text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#E75D2E]"
                  />
                </div>

                {/* Overtime */}
                <div>
                  <label className="block text-xs font-bold text-[#4B433B] mb-1">
                    Overtime Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editTerms.overtime}
                    onChange={(e) => setEditTerms({ ...editTerms, overtime: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-[#D5C8BA] bg-[#FAF8F5] text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#E75D2E]"
                  />
                </div>

                {/* Overtime Unit */}
                <div>
                  <label className="block text-xs font-bold text-[#4B433B] mb-1">
                    Overtime Type
                  </label>
                  <select
                    value={editTerms.overtimeUnit}
                    onChange={(e) => setEditTerms({ ...editTerms, overtimeUnit: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-[#D5C8BA] bg-[#FAF8F5] text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#E75D2E]"
                  >
                    <option value="hourly">Hourly (₹/hr)</option>
                    <option value="fixed">Fixed Lump Sum</option>
                    <option value="undecided">Undecided (Clarify Later)</option>
                  </select>
                </div>
              </div>

              {/* Payment Schedule */}
              <div>
                <label className="block text-xs font-bold text-[#4B433B] mb-1">
                  Payment Schedule
                </label>
                <input
                  type="text"
                  value={editTerms.paymentSchedule}
                  onChange={(e) => setEditTerms({ ...editTerms, paymentSchedule: e.target.value })}
                  required
                  className="w-full p-2.5 rounded-xl border border-[#D5C8BA] bg-[#FAF8F5] text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#E75D2E]"
                />
              </div>

              {/* Scope of Work */}
              <div>
                <label className="block text-xs font-bold text-[#4B433B] mb-1">
                  Scope of Work
                </label>
                <input
                  type="text"
                  value={editTerms.scopeOfWork}
                  onChange={(e) => setEditTerms({ ...editTerms, scopeOfWork: e.target.value })}
                  required
                  className="w-full p-2.5 rounded-xl border border-[#D5C8BA] bg-[#FAF8F5] text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#E75D2E]"
                />
              </div>

              {/* Modal Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsProposeModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#D5C8BA] bg-white text-xs font-semibold text-[#5A4F46] hover:bg-[#F8F4E9] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPublishingTerms}
                  className="px-5 py-2 rounded-xl bg-[#E75D2E] hover:bg-[#D25023] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  {isPublishingTerms ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>Publish Version {agreementVersion + 1} & Notify Worker</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
