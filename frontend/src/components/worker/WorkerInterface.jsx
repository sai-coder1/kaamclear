import { useState, useRef, useEffect, useCallback } from 'react'
import {
  ArrowLeft,
  Volume2,
  Play,
  Pause,
  Check,
  CheckCircle2,
  X,
  Mic,
  MicOff,
  AlertCircle,
  AlertTriangle,
  IndianRupee,
  Clock,
  Sparkles,
  Calendar,
  Send,
  MessageSquare,
  HelpCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import { LanguageSwitcher } from '../common/LanguageSwitcher'
import { useLanguage } from '../../context/useLanguage'
import workerHeroImg from '../../assets/worker-hero.jpg'
import { getApiBaseUrl } from '../../config/api'
import { formatApiErrorMessage } from '../../utils/apiError'

export function WorkerInterface({
  onBack,
  onProceedToSession,
  agreement,
}) {
  const {
    activeLanguage,
    setActiveLanguage,
    participantLanguages,
    setParticipantLanguage,
    supportedLanguages,
    t,
  } = useLanguage()

  // 1. Session ID lookup from query parameters or props
  const [sessionId] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      return params.get('session') || params.get('sessionId') || agreement?.sessionId || null
    } catch {
      return agreement?.sessionId || null
    }
  })

  // Backend session & synchronization states
  const [backendSession, setBackendSession] = useState(null)
  const [isLoadingSession, setIsLoadingSession] = useState(Boolean(sessionId))
  const [sessionLoadError, setSessionLoadError] = useState(null)
  const [isSubmittingResponse, setIsSubmittingResponse] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const [termsUpdatedNotice, setTermsUpdatedNotice] = useState(null)

  // 4 Worker Sub-steps matching design reference:
  // 1 = Welcome & Language, 2 = Agreement Terms Review, 3 = Listen to Agreement, 4 = Worker Response (Got it!)
  const [workerStep, setWorkerStepState] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      const ws = parseInt(params.get('workerStep'), 10)
      if (ws >= 1 && ws <= 4) return ws
      const sid = params.get('session') || params.get('sessionId') || agreement?.sessionId || agreement?.session_id
      if (sid) {
        const saved = sessionStorage.getItem(`kaamclear_worker_step_${sid}`)
        const parsed = parseInt(saved, 10)
        if (parsed >= 1 && parsed <= 4) return parsed
      }
    } catch {
      // ignore
    }
    return 1
  })

  const setWorkerStep = useCallback((step) => {
    setWorkerStepState(step)
    try {
      const sid = sessionId || agreement?.sessionId || agreement?.session_id
      if (sid) {
        sessionStorage.setItem(`kaamclear_worker_step_${sid}`, step.toString())
      }
    } catch {
      // ignore
    }
  }, [sessionId, agreement])

  // Audio Playback State for Screen 3
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const audioRef = useRef(null)

  // Worker Response States for Screen 4
  const [selectedResponse, setSelectedResponse] = useState(null) // 'understand' | 'question' | 'disagree' | null
  const [isRecordingQuestion, setIsRecordingQuestion] = useState(false)
  const [questionSeconds, setQuestionSeconds] = useState(0)
  const [questionRecorded, setQuestionRecorded] = useState(false)
  const questionTimerRef = useRef(null)

  // Renegotiation terms for "I Disagree"
  const [disagreeTerms, setDisagreeTerms] = useState({
    wage: false,
    hours: false,
    overtime: false,
    payment: false,
  })
  const [disagreeNotes, setDisagreeNotes] = useState('')
  const [responseSubmitted, setResponseSubmitted] = useState(false)

  // Phase 3 & 4: Fetch actual agreement from backend and poll every 3.5 seconds
  useEffect(() => {
    if (!sessionId) return

    let isMounted = true
    const fetchSession = async (isInitial = false) => {
      try {
        if (isInitial) setIsLoadingSession(true)
        const API_BASE = getApiBaseUrl()
        const res = await fetch(`${API_BASE}/api/sessions/${sessionId}`)
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error(`Agreement session #${sessionId} was not found. Please verify the link with your contractor.`)
          }
          throw new Error(`Failed to load session (HTTP ${res.status}).`)
        }
        const data = await res.json()
        if (!isMounted) return

        setBackendSession((prev) => {
          // If contractor incremented version, notify worker & reset response state
          if (prev && data.agreement_version > prev.agreement_version) {
            setTermsUpdatedNotice(`The contractor updated the agreement terms to Version ${data.agreement_version}. Please review the updated conditions below.`)
            setResponseSubmitted(false)
            setSelectedResponse(null)
            setWorkerStep(2)
          }
          return data
        })

        // If worker language preference was stored in backend session and worker hasn't set one yet
        if (isInitial && data.worker_language && !participantLanguages?.worker) {
          setParticipantLanguage('worker', data.worker_language)
        }

        setSessionLoadError(null)
      } catch (err) {
        if (isMounted) {
          console.error('Session fetch error:', err)
          if (isInitial) setSessionLoadError(err.message)
        }
      } finally {
        if (isMounted && isInitial) setIsLoadingSession(false)
      }
    }

    fetchSession(true)
    const interval = setInterval(() => fetchSession(false), 3500)

    return () => {
      isMounted = false
      clearInterval(interval)
    }
  }, [sessionId, participantLanguages?.worker, setParticipantLanguage, setWorkerStep])

  // Ensure worker language preference is synchronized
  const workerLang = participantLanguages?.worker || activeLanguage || 'hi'
  const workerMeta = supportedLanguages.find((l) => l.code === workerLang) || supportedLanguages[2]
  const contractorLang = backendSession?.contractor_language || participantLanguages?.contractor || 'te'
  const contractorMeta = supportedLanguages.find((l) => l.code === contractorLang) || supportedLanguages[0]

  // Switch language for the worker
  const handleSelectLanguage = (langCode) => {
    setActiveLanguage(langCode)
    setParticipantLanguage('worker', langCode)
  }

  // Current terms values: populate directly from backend data when available
  const currentSession = backendSession || agreement
  const dailyWage = currentSession?.daily_wage !== undefined ? currentSession.daily_wage : (currentSession?.dailyWage ?? null)
  const workingHours = currentSession?.working_hours !== undefined ? currentSession.working_hours : (currentSession?.workingHours ?? null)
  const overtime = currentSession?.overtime !== undefined ? currentSession.overtime : (currentSession?.overtime ?? null)
  const overtimeUnit = currentSession?.overtime_unit || currentSession?.overtimeUnit || 'unconfirmed'
  const paymentSchedule = currentSession?.payment_schedule || currentSession?.paymentSchedule || 'Every Saturday'
  const agreementVersion = currentSession?.agreement_version || currentSession?.agreementVersion || 1

  // Determine whether any term is unresolved or unconfirmed
  const isOvertimeAmbiguous = overtimeUnit === 'unconfirmed'
  const isOvertimeUndecided = overtimeUnit === 'undecided'
  const hasUnresolvedTerms = isOvertimeAmbiguous || isOvertimeUndecided

  // Live Sarvam narration & translation state
  const [narrationData, setNarrationData] = useState(null)
  const [isNarrating, setIsNarrating] = useState(false)
  const [narrationError, setNarrationError] = useState(null)

  // Fetch synthesized voice speech and translation in worker's chosen language whenever session or language changes
  useEffect(() => {
    if (!sessionId) return

    let isMounted = true
    const fetchNarration = async () => {
      setIsNarrating(true)
      setNarrationError(null)
      try {
        const API_BASE = getApiBaseUrl()
        const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/narrate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target_language: workerLang }),
        })
        if (!res.ok) {
          const errData = await res.json().catch(() => null)
          throw new Error(formatApiErrorMessage(errData, res.status))
        }
        const data = await res.json()
        if (isMounted) {
          setNarrationData(data)
          setIsNarrating(false)
        }
      } catch (err) {
        if (isMounted) {
          console.error('Narration fetch error:', err)
          setNarrationError(err.message)
          setIsNarrating(false)
        }
      }
    }

    fetchNarration()
    return () => {
      isMounted = false
    }
  }, [sessionId, agreementVersion, workerLang])

  // Real translated audio / text from live narration or session payload
  const audioSrc = narrationData?.audio_base64
    ? `data:audio/wav;base64,${narrationData.audio_base64}`
    : currentSession?.translated_audio_base64
      ? `data:audio/wav;base64,${currentSession.translated_audio_base64}`
      : (currentSession?.translatedAudioUrl || null)

  // Safeguard: never show stale ₹700 sample text if session has a different daily wage
  const isStaleSampleText = (text) => {
    if (!text) return true
    if (text.includes('700') && dailyWage !== 700) return true
    return false
  }

  const translatedText = narrationData?.translated_text
    ? narrationData.translated_text
    : (currentSession?.translated_text && !isStaleSampleText(currentSession.translated_text))
      ? currentSession.translated_text
      : (currentSession?.transcript && !isStaleSampleText(currentSession.transcript))
        ? currentSession.transcript
        : null

  // Audio control
  const togglePlayAudio = () => {
    if (!audioRef.current || !audioSrc) return
    if (isPlaying) {
      audioRef.current.pause()
      setIsPlaying(false)
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch((err) => {
        console.warn('Playback error:', err)
        setIsPlaying(false)
      })
    }
  }

  const handleAudioTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime)
      setDuration(audioRef.current.duration || 0)
    }
  }

  const handleAudioEnded = () => {
    setIsPlaying(false)
    setCurrentTime(0)
  }

  // Format seconds to mm:ss
  const formatTime = (secs) => {
    if (isNaN(secs) || secs === 0) return '0:00'
    const m = Math.floor(secs / 60)
    const s = Math.floor(secs % 60)
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  // Worker Question Voice UI simulation
  const toggleQuestionRecording = () => {
    if (isRecordingQuestion) {
      clearInterval(questionTimerRef.current)
      setIsRecordingQuestion(false)
      setQuestionRecorded(true)
    } else {
      setQuestionSeconds(0)
      setQuestionRecorded(false)
      setIsRecordingQuestion(true)
      questionTimerRef.current = setInterval(() => {
        setQuestionSeconds((prev) => prev + 1)
      }, 1000)
    }
  }

  const toggleDisagreeTerm = (termKey) => {
    setDisagreeTerms((prev) => ({
      ...prev,
      [termKey]: !prev[termKey],
    }))
  }

  const handleSubmitResponse = async () => {
    if (!selectedResponse) return

    if (!sessionId) {
      // Local prototype fallback mode if no session ID is attached
      setResponseSubmitted(true)
      return
    }

    setIsSubmittingResponse(true)
    setSubmitError(null)

    try {
      const API_BASE = getApiBaseUrl()
      let message = null
      let selectedTermsList = []
      let apiResponseType = 'understood'

      if (selectedResponse === 'question') {
        apiResponseType = 'question'
        message = disagreeNotes.trim() || 'Worker asked a question via voice/chat.'
      } else if (selectedResponse === 'disagree') {
        apiResponseType = 'request_changes'
        selectedTermsList = Object.keys(disagreeTerms).filter((k) => disagreeTerms[k])
        message = disagreeNotes.trim() || 'Worker requested changes to terms.'
      } else {
        // 'understand' maps to canonical backend type 'understood'
        apiResponseType = 'understood'
        message = 'Worker reviewed and understood the terms.'
      }

      const payload = {
        responseType: apiResponseType,
        message,
        selectedTerms: selectedTermsList,
        agreementVersion: agreementVersion,
      }

      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        const errorMsg = formatApiErrorMessage(errJson, res.status)
        throw new Error(errorMsg)
      }

      setResponseSubmitted(true)
    } catch (err) {
      console.error('Failed to submit worker response:', err)
      setSubmitError(err.message || 'Failed to submit response.')
    } finally {
      setIsSubmittingResponse(false)
    }
  }

  // Cleanup timers & audio on unmount
  useEffect(() => {
    return () => {
      if (questionTimerRef.current) clearInterval(questionTimerRef.current)
    }
  }, [])

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1E1916] flex flex-col justify-between selection:bg-[#FCE5D8]">
      {/* Hidden Audio Player for real synthesized speech if present */}
      {audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          onTimeUpdate={handleAudioTimeUpdate}
          onLoadedMetadata={handleAudioTimeUpdate}
          onEnded={handleAudioEnded}
          onError={() => setIsPlaying(false)}
          className="hidden"
        />
      )}

      {/* Top Mobile-First Header */}
      <header className="sticky top-0 z-30 bg-[#FAF7F2]/95 backdrop-blur-md border-b border-[#EBE3D7] px-4 py-3 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {workerStep > 1 ? (
            <button
              type="button"
              onClick={() => setWorkerStep((s) => s - 1)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#5C5349] hover:bg-[#EFE7DC] transition-colors cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            onBack && (
              <button
                type="button"
                onClick={onBack}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#5C5349] hover:bg-[#EFE7DC] transition-colors cursor-pointer"
                aria-label="Back to role selection"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )
          )}

          {/* KaamClear Brand Emblem */}
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#E75D2E] text-white flex items-center justify-center shadow-2xs">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="w-4 h-4">
                <path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2z" />
                <path d="M10 10V5a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v5" />
                <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
              </svg>
            </div>
            <span className="font-semibold text-base sm:text-lg tracking-tight text-[#1E1916]">
              Kaam<span className="font-normal text-[#6B6158]">Clear</span>
            </span>
          </div>
        </div>

        {/* Language Switcher Dropdown */}
        <div className="flex items-center gap-2">
          {sessionId && (
            <span className="hidden sm:inline-block text-[11px] font-mono text-[#7A7167] bg-[#EFE8DD] px-2 py-0.5 rounded-md border border-[#DFD6CA]">
              #{sessionId.slice(0, 8)}
            </span>
          )}
          <LanguageSwitcher
            currentLanguage={workerLang}
            onSelectLanguage={handleSelectLanguage}
          />
        </div>
      </header>

      {/* Main Content Viewport (Mobile-first container capped at 480px, responsive on tablet/desktop) */}
      <main className="flex-1 max-w-md mx-auto w-full px-5 py-4 sm:py-6 flex flex-col justify-between">
        {/* Loading session from backend state */}
        {isLoadingSession && (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 animate-fadeIn">
            <Loader2 className="w-9 h-9 animate-spin text-[#E75D2E]" />
            <h3 className="text-base font-bold text-[#1E1916]">Loading Work Agreement</h3>
            <p className="text-xs text-[#7A7167]">Connecting to KaamClear shared session #{sessionId}...</p>
          </div>
        )}

        {/* Session load error state */}
        {sessionLoadError && !isLoadingSession && (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4 animate-fadeIn">
            <div className="w-14 h-14 rounded-full bg-[#FEF2F2] text-[#EF4444] flex items-center justify-center">
              <AlertCircle className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-[#1E1916]">Agreement Session Not Found</h3>
              <p className="text-xs text-[#786E64] max-w-xs mx-auto leading-relaxed">{sessionLoadError}</p>
            </div>
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2.5 rounded-xl bg-[#E75D2E] hover:bg-[#D25023] text-white text-xs font-semibold cursor-pointer shadow-xs flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Connection</span>
              </button>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="px-4 py-2.5 rounded-xl border border-[#DFD6CA] hover:bg-[#F2ECE3] text-[#544C44] text-xs font-semibold cursor-pointer"
                >
                  Back to Roles
                </button>
              )}
            </div>
          </div>
        )}

        {/* Contractor updated terms notice banner */}
        {!isLoadingSession && !sessionLoadError && termsUpdatedNotice && (
          <div className="mb-4 p-3.5 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-xs flex items-start gap-2.5 animate-fadeIn">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
            <div className="flex-1">
              <span className="font-bold block">Agreement Terms Updated by Contractor</span>
              <span className="text-[11px] text-[#78350F] block mt-0.5">{termsUpdatedNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setTermsUpdatedNotice(null)}
              className="text-[#92400E] hover:text-[#78350F] font-bold px-1"
            >
              ✕
            </button>
          </div>
        )}
        {/* =========================================================================
            SCREEN 1: WELCOME & LANGUAGE SELECTION
            ========================================================================= */}
        {!isLoadingSession && !sessionLoadError && workerStep === 1 && (
          <div className="flex-1 flex flex-col justify-between animate-fadeIn">
            <div>
              {/* Smiling Worker Photographic Banner */}
              <div className="relative w-full h-56 sm:h-64 rounded-3xl overflow-hidden shadow-xs border border-[#ECE4DA] bg-[#EAE2D5]">
                <img
                  src={workerHeroImg}
                  alt="Worker reviewing agreement terms"
                  className="w-full h-full object-cover object-[center_28%] filter brightness-[0.98] contrast-[1.05]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
              </div>

              {/* Title & Description */}
              <div className="text-center mt-6 space-y-2">
                <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1E1916] leading-tight tracking-tight">
                  {t('worker.welcomeHeading')}
                </h1>
                <p className="text-sm text-[#665D55] leading-relaxed max-w-xs mx-auto">
                  {t('worker.welcomeSubtitle')}
                </p>
              </div>

              {/* Language Selection Pills */}
              <div className="mt-7">
                <p className="text-xs font-semibold text-[#8C8379] uppercase tracking-wider text-center mb-3">
                  {t('worker.preferredLanguagePrompt')}
                </p>
                <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Preferred Language">
                  {supportedLanguages.map((lang) => {
                    const isSelected = workerLang === lang.code
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => handleSelectLanguage(lang.code)}
                        className={`py-3 px-2 rounded-2xl text-center transition-all cursor-pointer border ${isSelected
                          ? 'bg-[#FFF5F0] border-[#E75D2E] text-[#E75D2E] font-bold shadow-xs ring-2 ring-[#E75D2E]/20'
                          : 'bg-white border-[#E5DDD2] text-[#4A423A] hover:bg-[#FBF8F3]'
                          }`}
                      >
                        <div className="text-base leading-tight font-medium">
                          {lang.nativeName}
                        </div>
                        {lang.nativeName !== lang.name && (
                          <div className="text-[10px] text-[#8C8379] font-normal mt-0.5">
                            {lang.name}
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Continue CTA */}
            <div className="mt-8 pt-4">
              <button
                type="button"
                onClick={() => setWorkerStep(2)}
                className="w-full py-4 rounded-2xl bg-[#E75D2E] hover:bg-[#D25023] active:bg-[#BC441A] text-white font-semibold text-base sm:text-lg shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 group"
              >
                <span>{t('worker.continueBtn')}</span>
                <span className="transition-transform group-hover:translate-x-1 font-bold">➔</span>
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            SCREEN 2: AGREEMENT TERMS REVIEW ("Your Agreement Terms")
            ========================================================================= */}
        {workerStep === 2 && (
          <div className="flex-1 flex flex-col justify-between animate-fadeIn space-y-6">
            <div className="space-y-4">
              <div>
                <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1E1916] tracking-tight">
                  {t('worker.termsHeading')}
                </h2>
                <p className="text-xs sm:text-sm text-[#736B62] mt-1">
                  {t('worker.termsSubtitle')}
                </p>
              </div>

              {/* Terms Cards Grid */}
              <div className="space-y-3 pt-1">
                {/* 1. Daily Wage */}
                <div className="bg-white p-4 rounded-2xl border border-[#ECE5DB] shadow-2xs flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#FDF0EB] text-[#E75D2E] flex items-center justify-center shrink-0">
                    <IndianRupee className="w-6 h-6 stroke-[2.2]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs text-[#7A7167] font-medium block">
                      {t('worker.dailyWage')}
                    </span>
                    <span className="text-xl sm:text-2xl font-bold text-[#1E1916] tracking-tight block">
                      {dailyWage !== null && dailyWage !== undefined ? `₹${dailyWage}` : '—'}
                    </span>
                  </div>
                </div>

                {/* 2. Working Hours */}
                <div className="bg-white p-4 rounded-2xl border border-[#ECE5DB] shadow-2xs flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#FDF0EB] text-[#E75D2E] flex items-center justify-center shrink-0">
                    <Clock className="w-6 h-6 stroke-[2.2]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs text-[#7A7167] font-medium block">
                      {t('worker.workingHours')}
                    </span>
                    <span className="text-xl sm:text-2xl font-bold text-[#1E1916] tracking-tight block">
                      {workingHours !== null && workingHours !== undefined ? `${workingHours} hrs per day` : '—'}
                    </span>
                  </div>
                </div>

                {/* 3. Overtime Rate */}
                <div className="bg-white p-4 rounded-2xl border border-[#ECE5DB] shadow-2xs flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#FDF0EB] text-[#E75D2E] flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="w-6 h-6 stroke-[2.2]" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="text-xs text-[#7A7167] font-medium block">
                      {t('worker.overtime')}
                    </span>

                    {/* Value with unambiguous / unconfirmed / undecided handling */}
                    {isOvertimeUndecided ? (
                      <span className="text-lg font-bold text-[#B45309] block">
                        {t('worker.overtimeUndecidedUnit')}
                      </span>
                    ) : isOvertimeAmbiguous ? (
                      <span className="text-xl sm:text-2xl font-bold text-[#9A3515] block">
                        ₹{overtime}
                      </span>
                    ) : overtimeUnit === 'fixed' ? (
                      <span className="text-xl sm:text-2xl font-bold text-[#1E1916] block">
                        ₹{overtime} (Fixed)
                      </span>
                    ) : (
                      <span className="text-xl sm:text-2xl font-bold text-[#1E1916] block">
                        ₹{overtime} / hr
                      </span>
                    )}

                    {/* Ambiguity / Unresolved Warning Pills */}
                    {isOvertimeAmbiguous && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF0EB] text-[#9A3515] border border-[#FAD7CC] text-[11px] font-semibold">
                        <AlertCircle className="w-3.5 h-3.5 text-[#E75D2E]" />
                        <span>{t('worker.clarificationNeeded')}</span>
                      </div>
                    )}
                    {isOvertimeUndecided && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[11px] font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#D97706]" />
                        <span>{t('worker.unresolvedTerm')}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. Payment Schedule */}
                <div className="bg-white p-4 rounded-2xl border border-[#ECE5DB] shadow-2xs flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#FDF0EB] text-[#E75D2E] flex items-center justify-center shrink-0">
                    <Calendar className="w-6 h-6 stroke-[2.2]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs text-[#7A7167] font-medium block">
                      {t('worker.paymentSchedule')}
                    </span>
                    <span className="text-xl sm:text-2xl font-bold text-[#1E1916] tracking-tight block">
                      {paymentSchedule || 'Not specified'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Prominent warning if terms are unconfirmed/undecided */}
              {hasUnresolvedTerms && (
                <div className="p-3.5 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                  <div>
                    <span className="font-bold block">{t('worker.unresolvedBanner')}</span>
                    <span className="text-[11px] text-[#78350F] block mt-0.5">
                      {t('worker.unresolvedBannerSubtitle')}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="space-y-2.5 pt-4">
              <button
                type="button"
                onClick={() => setWorkerStep(3)}
                className="w-full py-4 rounded-2xl bg-[#E75D2E] hover:bg-[#D25023] text-white font-semibold text-base shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>{t('worker.listenToAgreementBtn')}</span>
              </button>

              <button
                type="button"
                onClick={() => setWorkerStep(4)}
                className="w-full py-3.5 rounded-2xl bg-white hover:bg-[#F5EFE7] border border-[#DFD6CA] text-[#4A423A] font-semibold text-sm transition-all cursor-pointer text-center"
              >
                {t('worker.continueToRespondBtn')}
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            SCREEN 3: LISTEN TO AGREEMENT
            ========================================================================= */}
        {workerStep === 3 && (
          <div className="flex-1 flex flex-col justify-between animate-fadeIn space-y-6">
            <div className="space-y-6 text-center">
              <div>
                <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1E1916] tracking-tight">
                  {t('worker.listenHeading')}
                </h2>
                <p className="text-xs sm:text-sm text-[#736B62] mt-1">
                  {t('worker.listenSubtitle')}
                </p>
              </div>

              {/* Large Circular Play/Pause Hero Button with Sound Waves */}
              <div className="py-2 flex items-center justify-center gap-3">
                {/* Left decorative soundwaves */}
                <div className="flex items-center gap-1 h-12 opacity-40">
                  <span className="w-1 h-4 bg-[#E75D2E] rounded-full" />
                  <span className="w-1 h-8 bg-[#E75D2E] rounded-full" />
                  <span className="w-1 h-12 bg-[#E75D2E] rounded-full" />
                  <span className="w-1 h-6 bg-[#E75D2E] rounded-full" />
                </div>

                <button
                  type="button"
                  onClick={togglePlayAudio}
                  disabled={!audioSrc || isNarrating}
                  className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center transition-all duration-300 shadow-md ${!audioSrc || isNarrating
                    ? 'bg-[#EADED2] text-[#8C8379] cursor-not-allowed opacity-60'
                    : isPlaying
                      ? 'bg-[#E75D2E] text-white scale-105 shadow-orange-300/50 shadow-lg'
                      : 'bg-[#E75D2E] hover:bg-[#D25023] text-white hover:scale-105 cursor-pointer'
                    }`}
                  aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
                >
                  {isNarrating ? (
                    <Loader2 className="w-10 h-10 text-white animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-10 h-10 fill-white" />
                  ) : (
                    <Play className="w-10 h-10 fill-white translate-x-0.5" />
                  )}
                </button>

                {/* Right decorative soundwaves */}
                <div className="flex items-center gap-1 h-12 opacity-40">
                  <span className="w-1 h-6 bg-[#E75D2E] rounded-full" />
                  <span className="w-1 h-12 bg-[#E75D2E] rounded-full" />
                  <span className="w-1 h-8 bg-[#E75D2E] rounded-full" />
                  <span className="w-1 h-4 bg-[#E75D2E] rounded-full" />
                </div>
              </div>

              {/* Pipeline Language Badge */}
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E3DBD0] text-xs font-semibold text-[#544C44] shadow-2xs">
                  <span>{contractorMeta.nativeName}</span>
                  <span>➔</span>
                  <span className="text-[#E75D2E]">{workerMeta.nativeName}</span>
                </span>
              </div>

              {/* Spoken Agreement Text Card */}
              <div className="bg-[#F0F5FA] rounded-2xl p-4 sm:p-5 border border-[#D9E5F2] text-left">
                {isNarrating ? (
                  <div className="flex items-center justify-center gap-2 py-3 text-xs sm:text-sm text-[#1E2E42]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#E75D2E]" />
                    <span>Preparing audio and translation in {workerMeta.nativeName || 'selected language'}...</span>
                  </div>
                ) : translatedText ? (
                  <p className="text-sm sm:text-base text-[#1E2E42] italic leading-relaxed">
                    "{translatedText}"
                  </p>
                ) : narrationError ? (
                  <div className="text-center py-2 text-xs text-[#DC2626]">
                    <p className="font-semibold text-sm mb-1">
                      {t('worker.audioNotAvailable')}
                    </p>
                    <p className="text-[#526478]">Daily wage: {dailyWage !== null && dailyWage !== undefined ? `₹${dailyWage}` : '—'} • Hours: {workingHours || '—'} • Overtime: {overtimeUnit === 'hourly' ? `₹${overtime}/hr` : overtimeUnit === 'fixed' ? `₹${overtime}` : 'Undecided'}</p>
                  </div>
                ) : (
                  <div className="text-center py-2 text-xs text-[#526478]">
                    <p className="font-semibold text-sm text-[#1E2E42] not-italic mb-1">
                      {t('worker.audioNotAvailable')}
                    </p>
                    <p>Daily wage: {dailyWage !== null && dailyWage !== undefined ? `₹${dailyWage}` : '—'} • Hours: {workingHours || '—'} • Overtime: {overtimeUnit === 'hourly' ? `₹${overtime}/hr` : overtimeUnit === 'fixed' ? `₹${overtime}` : 'Undecided'}</p>
                  </div>
                )}
              </div>

              {/* Audio progress scrubber (if audio exists) */}
              {audioSrc && (
                <div className="flex items-center gap-3 px-2 text-xs text-[#7A7168]">
                  <Volume2 className="w-4 h-4 shrink-0 text-[#E75D2E]" />
                  <div className="flex-1 h-2 bg-[#E6DDD2] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#E75D2E] transition-all"
                      style={{
                        width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono text-[11px] shrink-0">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>
              )}

              {/* Compact Agreement Summary Chip */}
              <div className="bg-white p-3.5 rounded-2xl border border-[#ECE5DB] flex items-center justify-center gap-2 text-xs text-[#2A2420]">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                <span className="font-semibold">{t('worker.agreementSummary')}:</span>
                <span className="text-[#595046]">
                  {dailyWage !== null && dailyWage !== undefined ? `₹${dailyWage}/day` : '—'} • {workingHours ? `${workingHours} hrs` : '—'} • {overtimeUnit === 'hourly' ? `₹${overtime}/hr` : overtimeUnit === 'fixed' ? `₹${overtime}` : 'Undecided'}
                </span>
              </div>
            </div>

            {/* Bottom Proceed CTA */}
            <div className="pt-4">
              <button
                type="button"
                onClick={() => setWorkerStep(4)}
                className="w-full py-4 rounded-2xl bg-[#E75D2E] hover:bg-[#D25023] text-white font-semibold text-base shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>{t('worker.iUnderstandBtn')}</span>
                <span>➔</span>
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            SCREEN 4: WORKER RESPONSE ("Got it!" - Choose an Option)
            ========================================================================= */}
        {workerStep === 4 && (
          <div className="flex-1 flex flex-col justify-between animate-fadeIn space-y-5">
            <div className="space-y-5">
              {/* Green Checkmark Badge & Got it! Heading */}
              <div className="text-center pt-2">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#22C55E] text-white flex items-center justify-center mx-auto shadow-md mb-3">
                  <Check className="w-8 h-8 sm:w-10 sm:h-10 stroke-[3]" />
                </div>
                <h2 className="font-editorial text-3xl font-semibold text-[#1E1916] tracking-tight">
                  {t('worker.responseHeading')}
                </h2>
                <p className="text-sm text-[#665D55] mt-1">
                  {t('worker.responseSubtitle')}
                </p>
              </div>

              {/* Live Contractor Reply Card */}
              {currentSession?.latest_response?.contractor_reply && (
                <div className="p-4 rounded-2xl bg-[#F0FDF4] border border-[#86EFAC] text-xs text-[#166534] space-y-2.5 shadow-sm animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-sm text-[#15803D]">
                      <MessageSquare className="w-4 h-4" />
                      <span>Contractor Replied</span>
                    </div>
                    {currentSession.latest_response.contractor_reply_at && (
                      <span className="text-[10px] text-[#16A34A] font-mono">
                        {new Date(currentSession.latest_response.contractor_reply_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#BBF7D0] text-[#14532D] space-y-1">
                    <p className="font-semibold text-xs sm:text-sm">
                      &ldquo;{currentSession.latest_response.contractor_reply_translated || currentSession.latest_response.contractor_reply}&rdquo;
                    </p>
                    {currentSession.latest_response.contractor_reply_translated && currentSession.latest_response.contractor_reply_translated !== currentSession.latest_response.contractor_reply && (
                      <p className="text-[11px] text-[#65A30D] italic">
                        Original: &ldquo;{currentSession.latest_response.contractor_reply}&rdquo;
                      </p>
                    )}
                  </div>
                  {currentSession.latest_response.contractor_reply_audio_base64 && (
                    <button
                      type="button"
                      onClick={() => {
                        const replyAudio = new Audio(`data:audio/wav;base64,${currentSession.latest_response.contractor_reply_audio_base64}`)
                        replyAudio.play()
                      }}
                      className="w-full py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold cursor-pointer flex items-center justify-center gap-2 shadow-2xs"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>Listen to Contractor's Voice Reply</span>
                    </button>
                  )}
                </div>
              )}

              {/* Compact Agreement Terms Summary on Screen 4 */}
              <div className="bg-white p-3 rounded-2xl border border-[#ECE5DB] flex items-center justify-between gap-2 text-xs text-[#2A2420] shadow-2xs">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#FAF5EE] text-[#7A3E2C] font-bold text-[11px] border border-[#EADBCC]">
                    v{agreementVersion}
                  </span>
                  <span className="font-bold text-xs sm:text-sm text-[#1E1916]">
                    ₹{dailyWage} / day • {workingHours} hrs
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setWorkerStep(2)}
                  className="text-xs text-[#E75D2E] font-semibold hover:underline cursor-pointer"
                >
                  Review Terms
                </button>
              </div>

              {/* Sub-heading */}
              <div>
                <p className="text-xs font-semibold text-[#8C8379] uppercase tracking-wider">
                  {t('worker.chooseOptionTitle')}
                </p>
              </div>

              {/* 3 Main Accessible Worker Action Cards */}
              <div className="space-y-3">
                {/* 1. Green: I Understand */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedResponse('understand')
                    setResponseSubmitted(false)
                  }}
                  className={`w-full p-4 rounded-2xl text-white transition-all cursor-pointer text-left flex items-center gap-3.5 shadow-sm hover:shadow-md ${selectedResponse === 'understand'
                    ? 'bg-[#15803D] ring-3 ring-[#22C55E]/40'
                    : 'bg-[#22C55E] hover:bg-[#16A34A]'
                    }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                    <Check className="w-6 h-6 stroke-[3]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-base font-bold leading-tight">
                      {t('worker.actionUnderstandTitle')}
                    </div>
                    <div className="text-xs text-white/90 font-normal mt-0.5">
                      {t('worker.actionUnderstandSub')}
                    </div>
                  </div>
                </button>

                {/* 2. Blue: I Have a Question */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedResponse('question')
                    setResponseSubmitted(false)
                  }}
                  className={`w-full p-4 rounded-2xl text-white transition-all cursor-pointer text-left flex items-center gap-3.5 shadow-sm hover:shadow-md ${selectedResponse === 'question'
                    ? 'bg-[#1D4ED8] ring-3 ring-[#3B82F6]/40'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                    }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                    <Mic className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-base font-bold leading-tight">
                      {t('worker.actionQuestionTitle')}
                    </div>
                    <div className="text-xs text-white/90 font-normal mt-0.5">
                      {t('worker.actionQuestionSub')}
                    </div>
                  </div>
                </button>

                {/* 3. Red / Coral: I Disagree / Request Changes */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedResponse('disagree')
                    setResponseSubmitted(false)
                  }}
                  className={`w-full p-4 rounded-2xl text-white transition-all cursor-pointer text-left flex items-center gap-3.5 shadow-sm hover:shadow-md ${selectedResponse === 'disagree'
                    ? 'bg-[#B91C1C] ring-3 ring-[#EF4444]/40'
                    : 'bg-[#EF4444] hover:bg-[#DC2626]'
                    }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                    <X className="w-6 h-6 stroke-[2.5]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-base font-bold leading-tight">
                      {t('worker.actionDisagreeTitle')}
                    </div>
                    <div className="text-xs text-white/90 font-normal mt-0.5">
                      {t('worker.actionDisagreeSub')}
                    </div>
                  </div>
                </button>
              </div>

              {/* Dynamic Interactive Panel Based on Worker's Choice */}

              {/* Modal / Card for "I Have a Question" */}
              {selectedResponse === 'question' && (
                <div className="p-4 rounded-2xl bg-white border border-[#BFDBFE] shadow-sm space-y-3.5 animate-fadeIn">
                  <div className="flex items-center justify-between pb-2 border-b border-[#EFF6FF]">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#1D4ED8]">
                      <HelpCircle className="w-4 h-4" />
                      <span>{t('worker.askQuestionModalTitle')}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedResponse(null)}
                      className="text-[#8C8379] hover:text-[#1E1916] text-xs font-semibold cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  <p className="text-xs text-[#526478]">
                    {t('worker.askQuestionPrompt')}
                  </p>

                  <div className="space-y-2">
                    <textarea
                      value={disagreeNotes}
                      onChange={(e) => setDisagreeNotes(e.target.value)}
                      rows={2}
                      placeholder="Type your question here (e.g. क्या अतिरिक्त काम के पैसे अलग मिलेंगे?)..."
                      className="w-full text-xs p-2.5 rounded-xl border border-[#BFDBFE] bg-[#F8FAFC] text-[#1E1916] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]/30"
                    />

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={toggleQuestionRecording}
                          className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-sm ${isRecordingQuestion
                            ? 'bg-[#EF4444] text-white animate-pulse'
                            : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                            }`}
                          aria-label="Record question"
                        >
                          {isRecordingQuestion ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        </button>
                        <span className="text-[11px] font-medium text-[#475569]">
                          {isRecordingQuestion
                            ? `Recording (${questionSeconds}s)... Tap to stop`
                            : questionRecorded
                            ? 'Voice note recorded! Tap mic to re-record'
                            : 'Or tap mic to record audio'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSubmitResponse}
                    disabled={isSubmittingResponse}
                    className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    {isSubmittingResponse ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{isSubmittingResponse ? 'Submitting Question...' : t('worker.submitResponseBtn')}</span>
                  </button>
                </div>
              )}

              {/* Modal / Card for "I Disagree / Request Changes" */}
              {selectedResponse === 'disagree' && (
                <div className="p-4 rounded-2xl bg-white border border-[#FECDD3] shadow-sm space-y-3.5 animate-fadeIn">
                  <div className="flex items-center justify-between pb-2 border-b border-[#FFF1F2]">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#BE123C]">
                      <MessageSquare className="w-4 h-4" />
                      <span>{t('worker.requestChangesModalTitle')}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedResponse(null)}
                      className="text-[#8C8379] hover:text-[#1E1916] text-xs font-semibold cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  <p className="text-xs text-[#64748B]">
                    {t('worker.requestChangesPrompt')}
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => toggleDisagreeTerm('wage')}
                      className={`p-2.5 rounded-xl border text-left font-medium transition-colors cursor-pointer ${disagreeTerms.wage
                        ? 'bg-[#FFE4E6] border-[#F43F5E] text-[#9F1239]'
                        : 'bg-[#FAF7F2] border-[#E8DFD4] text-[#4A423A]'
                        }`}
                    >
                      {t('worker.renegotiateWage', { wage: dailyWage })}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleDisagreeTerm('hours')}
                      className={`p-2.5 rounded-xl border text-left font-medium transition-colors cursor-pointer ${disagreeTerms.hours
                        ? 'bg-[#FFE4E6] border-[#F43F5E] text-[#9F1239]'
                        : 'bg-[#FAF7F2] border-[#E8DFD4] text-[#4A423A]'
                        }`}
                    >
                      {t('worker.renegotiateHours', { hours: workingHours })}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleDisagreeTerm('overtime')}
                      className={`p-2.5 rounded-xl border text-left font-medium transition-colors cursor-pointer ${disagreeTerms.overtime
                        ? 'bg-[#FFE4E6] border-[#F43F5E] text-[#9F1239]'
                        : 'bg-[#FAF7F2] border-[#E8DFD4] text-[#4A423A]'
                        }`}
                    >
                      {t('worker.renegotiateOvertime')}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleDisagreeTerm('payment')}
                      className={`p-2.5 rounded-xl border text-left font-medium transition-colors cursor-pointer ${disagreeTerms.payment
                        ? 'bg-[#FFE4E6] border-[#F43F5E] text-[#9F1239]'
                        : 'bg-[#FAF7F2] border-[#E8DFD4] text-[#4A423A]'
                        }`}
                    >
                      {t('worker.renegotiatePayment')}
                    </button>
                  </div>

                  <textarea
                    value={disagreeNotes}
                    onChange={(e) => setDisagreeNotes(e.target.value)}
                    rows={2}
                    placeholder={t('worker.notesPlaceholder')}
                    className="w-full text-xs p-2.5 rounded-xl border border-[#DFD6CA] bg-[#FAF8F5] text-[#1E1916] focus:outline-hidden focus:ring-2 focus:ring-[#E75D2E]/30"
                  />

                  <p className="text-[11px] text-[#64748B]">
                    {t('worker.unconnectedNotice')}
                  </p>

                  <button
                    type="button"
                    onClick={handleSubmitResponse}
                    disabled={isSubmittingResponse}
                    className="w-full py-2.5 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-semibold cursor-pointer shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    {isSubmittingResponse ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{isSubmittingResponse ? 'Submitting...' : t('worker.submitResponseBtn')}</span>
                  </button>
                </div>
              )}

              {/* Confirmation for "I Understand" */}
              {selectedResponse === 'understand' && !responseSubmitted && (
                <div className="p-4 rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] space-y-2 animate-fadeIn">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                    <span>Confirm Agreement Understanding</span>
                  </div>
                  <p className="text-[11px] text-[#14532D]">
                    Click confirm to record your understanding of these terms with the contractor.
                  </p>
                  <button
                    type="button"
                    onClick={handleSubmitResponse}
                    disabled={isSubmittingResponse}
                    className="w-full py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    {isSubmittingResponse ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    )}
                    <span>{isSubmittingResponse ? 'Saving Response...' : 'Confirm & Send to Contractor'}</span>
                  </button>
                </div>
              )}

              {/* Submission Error Banner */}
              {submitError && (
                <div className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs flex items-start gap-2.5 animate-fadeIn">
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#EF4444] mt-0.5" />
                  <div className="flex-1">
                    <span className="font-bold block">Failed to send response</span>
                    <span className="text-[11px] text-[#7F1D1D] block mt-0.5">{submitError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSubmitResponse}
                    className="px-2.5 py-1 rounded-md bg-[#EF4444] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Final Success Feedback Banner */}
              {responseSubmitted && (
                <div className="p-4 rounded-2xl bg-[#F0FDF4] border border-[#86EFAC] text-xs text-[#166534] space-y-2 animate-fadeIn">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
                    <span>Response Recorded & Saved!</span>
                  </div>
                  <p className="text-[11px] text-[#14532D]">
                    Your choice ({selectedResponse === 'disagree' ? 'REQUEST CHANGES' : selectedResponse.toUpperCase()}) was recorded in Session #{sessionId ? sessionId.slice(0, 8) : 'active'}. The contractor can see your response.
                  </p>
                  {hasUnresolvedTerms && (
                    <div className="p-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[11px]">
                      ⚠️ <strong>Note:</strong> Overtime rate is marked as unconfirmed or undecided and remains unresolved on this agreement.
                    </div>
                  )}
                  {onProceedToSession && (
                    <button
                      type="button"
                      onClick={onProceedToSession}
                      className="mt-2 w-full py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                    >
                      View Live Agreement Preview ➔
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Status Pill */}
            <div className="pt-2">
              <div className="p-3 rounded-2xl bg-[#F3ECE0] border border-[#E4DACD] text-xs text-[#6E6357] flex items-start gap-2 text-left">
                {sessionId ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#16A34A]" />
                    <div className="text-[11px] leading-relaxed">
                      <span className="font-semibold block text-[#38312B]">
                        Connected to Session #{sessionId.slice(0, 8)} (v{agreementVersion})
                      </span>
                      <span>Responses are synchronized with the contractor via SQLite backend.</span>
                    </div>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#8C8379]" />
                    <div className="text-[11px] leading-relaxed">
                      <span className="font-semibold block">{t('worker.responseNotice')}</span>
                      <span>{t('worker.unconnectedNotice')}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Decorative City Skyline Footer Silhouette (matching reference aesthetic) */}
      <footer className="w-full shrink-0 pt-4 overflow-hidden select-none pointer-events-none opacity-45">
        <svg
          viewBox="0 0 400 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-8 text-[#D9CFBE]"
          preserveAspectRatio="none"
        >
          {/* Construction Skyline silhouette with cranes and buildings */}
          <path
            d="M0 36H400V30H385V24H370V30H350V16H340V30H320V22H305V30H290V12H275V30H255V18H240V30H220V25H205V30H190V14H180V8L170 3V8H165V30H145V20H130V30H110V16H95V30H80V26H65V30H50V14H40V30H20V22H10V30H0V36Z"
            fill="currentColor"
          />
          {/* Crane lines */}
          <path d="M170 3L200 3M170 3L140 10M185 3V14" stroke="currentColor" strokeWidth="1.2" />
          <path d="M40 14L60 14M40 14L25 18" stroke="currentColor" strokeWidth="1" />
        </svg>
      </footer>
    </div>
  )
}
