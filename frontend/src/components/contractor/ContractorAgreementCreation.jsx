import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Mic,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Check,
  AlertCircle,
  AlertTriangle,
  Plus,
  Minus,
  Edit3,
  Loader2,
  Volume2,
  Pause,
  Languages,
  Square,
  Copy,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  HelpCircle,
  Send,
} from 'lucide-react'
import { LanguageSwitcher } from '../common/LanguageSwitcher'
import { useLanguage } from '../../context/useLanguage'
import { parseAgreementSpeech } from '../../utils/speechParser'
import { getApiBaseUrl } from '../../config/api'
import { formatApiErrorMessage } from '../../utils/apiError'

export function ContractorAgreementCreation({ onBack, onShareWithWorker, initialAgreement }) {
  const { activeLanguage, participantLanguages, supportedLanguages, t } = useLanguage()

  // Structured Agreement Terms State (defaults: ₹700, 8h, ₹100/hr, Every Saturday)
  const [agreement, setAgreement] = useState(() => ({
    dailyWage: initialAgreement?.daily_wage ?? initialAgreement?.dailyWage ?? 700,
    workingHours: initialAgreement?.working_hours ?? initialAgreement?.workingHours ?? 8,
    overtime: initialAgreement?.overtime ?? 100,
    overtimeUnit: initialAgreement?.overtime_unit ?? initialAgreement?.overtimeUnit ?? 'hourly', // 'hourly' | 'fixed' | 'undecided' | 'unconfirmed'
    paymentSchedule: initialAgreement?.payment_schedule ?? initialAgreement?.paymentSchedule ?? 'Every Saturday',
    scopeOfWork: initialAgreement?.scope_of_work ?? initialAgreement?.scopeOfWork ?? 'Masonry & Plastering',
  }))

  const [clarificationError, setClarificationError] = useState(null)

  // Real backend shared session state: initialized from initialAgreement when reopening an existing session
  const [activeSession, setActiveSession] = useState(() => {
    const sid = initialAgreement?.session_id || initialAgreement?.sessionId
    if (sid) {
      return {
        session_id: sid,
        status: initialAgreement.status || 'awaiting_worker_response',
        agreement_version: initialAgreement.agreement_version || initialAgreement.agreementVersion || 1,
        shareable_url:
          initialAgreement.shareable_url ||
          initialAgreement.shareableUrl ||
          `${window.location.origin}/?session=${sid}`,
        daily_wage: initialAgreement.daily_wage ?? initialAgreement.dailyWage,
        working_hours: initialAgreement.working_hours ?? initialAgreement.workingHours,
        overtime: initialAgreement.overtime,
        overtime_unit: initialAgreement.overtime_unit || initialAgreement.overtimeUnit || 'hourly',
        payment_schedule: initialAgreement.payment_schedule || initialAgreement.paymentSchedule,
        scope_of_work: initialAgreement.scope_of_work || initialAgreement.scopeOfWork,
        contractor_language: initialAgreement.contractor_language || initialAgreement.contractorLanguage || 'te',
        worker_language: initialAgreement.worker_language || initialAgreement.workerLanguage || 'hi',
        transcript: initialAgreement.transcript,
        translated_text: initialAgreement.translated_text || initialAgreement.translatedText,
        is_mutually_confirmed: initialAgreement.is_mutually_confirmed ?? false,
        is_overtime_unresolved: initialAgreement.is_overtime_unresolved ?? false,
        latest_response: initialAgreement.latest_response || null,
        ...initialAgreement,
      }
    }
    return null
  })
  const [isCreatingSession, setIsCreatingSession] = useState(false)
  const [sessionError, setSessionError] = useState(null)
  const [linkCopied, setLinkCopied] = useState(false)
  const [, setWorkerResponses] = useState([])
  const [latestResponse, setLatestResponse] = useState(() => initialAgreement?.latest_response || null)
  const [contractorReplyText, setContractorReplyText] = useState('')
  const [isSubmittingReply, setIsSubmittingReply] = useState(false)
  const [replyStatus, setReplyStatus] = useState(null)
  const [hasUnsavedTermChanges, setHasUnsavedTermChanges] = useState(false)
  const [isUpdatingSession, setIsUpdatingSession] = useState(false)

  // Map participant language codes to BCP-47 supported by backend (te-IN and hi-IN)
  const LANGUAGE_CODE_MAP = {
    te: 'te-IN',
    hi: 'hi-IN',
    en: 'te-IN', // fallback for voice translation endpoint
  }

  const contractorLang = participantLanguages?.contractor || activeLanguage || 'te'
  const workerLang = participantLanguages?.worker || (contractorLang === 'te' ? 'hi' : 'te')

  const sourceLanguageCode = LANGUAGE_CODE_MAP[contractorLang] || 'te-IN'
  let targetLanguageCode = LANGUAGE_CODE_MAP[workerLang] || (sourceLanguageCode === 'te-IN' ? 'hi-IN' : 'te-IN')
  if (targetLanguageCode === sourceLanguageCode) {
    targetLanguageCode = sourceLanguageCode === 'te-IN' ? 'hi-IN' : 'te-IN'
  }

  const sourceMeta =
    supportedLanguages.find((l) => l.code === (sourceLanguageCode === 'te-IN' ? 'te' : 'hi')) || supportedLanguages[0]
  const targetMeta =
    supportedLanguages.find((l) => l.code === (targetLanguageCode === 'te-IN' ? 'te' : 'hi')) || supportedLanguages[2]

  // Voice recording & Sarvam API state
  const [isRecording, setIsRecording] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)

  // Helper to build canonical sentence matching structured terms
  const buildSentence = (agr) => {
    const otText =
      agr.overtimeUnit === 'hourly'
        ? `overtime ₹${agr.overtime ?? 100} per hour`
        : agr.overtimeUnit === 'fixed'
        ? `fixed overtime ₹${agr.overtime ?? 100}`
        : agr.overtimeUnit === 'undecided'
        ? 'overtime is not yet decided'
        : `overtime ₹${agr.overtime ?? 100}`
    return `Daily wage ₹${agr.dailyWage ?? 700}, ${agr.workingHours ?? 8} working hours, ${otText}, payment ${agr.paymentSchedule ?? 'Every Saturday'}`
  }

  // Voice Translation pipeline outputs
  const [hasVoiceRecorded, setHasVoiceRecorded] = useState(() => Boolean(initialAgreement?.transcript))
  const [recognizedTranscript, setRecognizedTranscript] = useState(() =>
    initialAgreement?.transcript || buildSentence({
      dailyWage: initialAgreement?.daily_wage ?? initialAgreement?.dailyWage ?? 700,
      workingHours: initialAgreement?.working_hours ?? initialAgreement?.workingHours ?? 8,
      overtime: initialAgreement?.overtime ?? 100,
      overtimeUnit: initialAgreement?.overtime_unit ?? initialAgreement?.overtimeUnit ?? 'hourly',
      paymentSchedule: initialAgreement?.payment_schedule ?? initialAgreement?.paymentSchedule ?? 'Every Saturday',
    })
  )
  const [translatedText, setTranslatedText] = useState(() => initialAgreement?.translated_text || initialAgreement?.translatedText || '')
  const [translatedAudioUrl, setTranslatedAudioUrl] = useState(null)
  const [isPlayingAudio, setIsPlayingAudio] = useState(false)

  // Transcript editing state
  const [isEditingTranscript, setIsEditingTranscript] = useState(false)
  const [editedTranscript, setEditedTranscript] = useState('')

  // Error handling
  const [speechError, setSpeechError] = useState(null)

  // Browser MediaRecorder capability check
  const [recorderSupported] = useState(() => {
    return (
      typeof window !== 'undefined' &&
      Boolean(window.navigator?.mediaDevices?.getUserMedia) &&
      Boolean(window.MediaRecorder)
    )
  })

  // Refs for audio recording and playback
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])
  const streamRef = useRef(null)
  const timerRef = useRef(null)
  const audioPlayerRef = useRef(null)

  // Send recorded audio to FastAPI backend
  const sendAudioToBackend = async (audioBlob, mimeType) => {
    setIsProcessing(true)
    setSpeechError(null)
    setClarificationError(null)

    try {
      let fileExt = '.webm'
      if (mimeType.includes('mp4')) fileExt = '.m4a'
      else if (mimeType.includes('ogg')) fileExt = '.ogg'
      else if (mimeType.includes('wav')) fileExt = '.wav'

      const audioFile = new File([audioBlob], `contractor_voice${fileExt}`, {
        type: audioBlob.type || mimeType || 'audio/webm',
      })

      const formData = new FormData()
      formData.append('file', audioFile)
      formData.append('source_language_code', sourceLanguageCode)
      formData.append('target_language_code', targetLanguageCode)

      const API_BASE = getApiBaseUrl()
      const response = await fetch(`${API_BASE}/api/voice/translate`, {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => null)
        throw new Error(formatApiErrorMessage(errorData, response.status))
      }

      const data = await response.json()

      // 1. Set recognized source transcript
      if (data.transcript) {
        setRecognizedTranscript(data.transcript)
        setHasVoiceRecorded(true)
      }

      // 2. Set translated worker text
      if (data.translated_text) {
        setTranslatedText(data.translated_text)
      }

      // 3. Set translated worker audio from base64
      if (data.audio_base64) {
        const mime = data.audio_mime_type || 'audio/wav'
        setTranslatedAudioUrl(`data:${mime};base64,${data.audio_base64}`)
      }

      // 4. Extract agreement fields from original confirmed transcript (not from unconfirmed translation)
      if (data.transcript) {
        const extracted = parseAgreementSpeech(data.transcript)
        if (Object.keys(extracted).length > 0) {
          setAgreement((prev) => ({
            ...prev,
            ...extracted,
            // If overtime unit was extracted as 'unconfirmed', preserve it to trigger explicit contractor clarification
            overtimeUnit: extracted.overtimeUnit || prev.overtimeUnit || 'hourly',
          }))
        }
      }
    } catch (err) {
      console.error('Voice translation error:', err)
      if (err.name === 'TypeError' && err.message.includes('fetch')) {
        setSpeechError(
          t('contractorCreate.connectionError') ||
          'Could not connect to FastAPI server at http://127.0.0.1:8000. Please ensure the backend is running.'
        )
      } else {
        setSpeechError(err.message || 'Failed to process voice audio. Please try again.')
      }
    } finally {
      setIsProcessing(false)
    }
  }

  // Stop recording and trigger processing
  const stopRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch (err) {
        console.warn('Error stopping MediaRecorder:', err)
      }
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }

    setIsRecording(false)
  }, [])

  // Start recording audio using MediaRecorder
  const startRecording = async () => {
    setSpeechError(null)
    setRecordingSeconds(0)

    if (!recorderSupported) {
      setSpeechError(t('contractorCreate.micUnsupported'))
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      audioChunksRef.current = []

      // Pick best supported MIME type
      let chosenMime = 'audio/webm'
      if (window.MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        chosenMime = 'audio/webm;codecs=opus'
      } else if (window.MediaRecorder.isTypeSupported('audio/webm')) {
        chosenMime = 'audio/webm'
      } else if (window.MediaRecorder.isTypeSupported('audio/mp4')) {
        chosenMime = 'audio/mp4'
      } else if (window.MediaRecorder.isTypeSupported('audio/ogg')) {
        chosenMime = 'audio/ogg'
      }

      const recorder = new MediaRecorder(stream, chosenMime ? { mimeType: chosenMime } : undefined)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.onstop = () => {
        if (audioChunksRef.current.length > 0) {
          const audioBlob = new Blob(audioChunksRef.current, {
            type: chosenMime || 'audio/webm',
          })
          if (audioBlob.size > 200) {
            sendAudioToBackend(audioBlob, chosenMime)
          } else {
            setSpeechError('Recording was too short. Please speak your agreement terms clearly.')
          }
        }
      }

      recorder.onerror = (e) => {
        console.error('MediaRecorder error:', e)
        setSpeechError('Audio recording error. Please try again.')
        stopRecording()
      }

      recorder.start(250)
      setIsRecording(true)

      // Start recording timer
      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1)
      }, 1000)
    } catch (err) {
      console.warn('getUserMedia error:', err)
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setSpeechError(
          'Microphone permission was denied. Please allow microphone access in your browser or edit terms directly below.'
        )
      } else {
        setSpeechError(`Could not access microphone: ${err.message}`)
      }
      setIsRecording(false)
    }
  }

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording()
    } else {
      startRecording()
    }
  }

  // Audio Playback handling for synthesized worker speech
  const toggleAudioPlayback = () => {
    if (!audioPlayerRef.current || !translatedAudioUrl) return

    if (isPlayingAudio) {
      audioPlayerRef.current.pause()
      setIsPlayingAudio(false)
    } else {
      audioPlayerRef.current.currentTime = 0
      audioPlayerRef.current
        .play()
        .then(() => setIsPlayingAudio(true))
        .catch((err) => {
          console.warn('Playback error:', err)
          setIsPlayingAudio(false)
        })
    }
  }

  // Update specific field directly
  const handleFieldChange = (field, value) => {
    setAgreement((prev) => {
      const next = { ...prev, [field]: value }
      if (!hasVoiceRecorded) {
        setRecognizedTranscript(buildSentence(next))
      }
      return next
    })
    if (activeSession) {
      setHasUnsavedTermChanges(true)
    }
  }

  // Quick increment/decrement buttons
  const adjustWage = (amount) => {
    setAgreement((prev) => {
      const next = { ...prev, dailyWage: Math.max(100, Number(prev.dailyWage || 0) + amount) }
      if (!hasVoiceRecorded) {
        setRecognizedTranscript(buildSentence(next))
      }
      return next
    })
    if (activeSession) setHasUnsavedTermChanges(true)
  }

  const adjustHours = (amount) => {
    setAgreement((prev) => {
      const next = { ...prev, workingHours: Math.max(1, Math.min(24, Number(prev.workingHours || 0) + amount)) }
      if (!hasVoiceRecorded) {
        setRecognizedTranscript(buildSentence(next))
      }
      return next
    })
    if (activeSession) setHasUnsavedTermChanges(true)
  }

  const adjustOvertime = (amount) => {
    setAgreement((prev) => {
      const next = { ...prev, overtime: Math.max(0, Number(prev.overtime || 0) + amount) }
      if (!hasVoiceRecorded) {
        setRecognizedTranscript(buildSentence(next))
      }
      return next
    })
    if (activeSession) setHasUnsavedTermChanges(true)
  }

  // Handle manual transcript edit
  const startEditing = () => {
    setEditedTranscript(recognizedTranscript)
    setIsEditingTranscript(true)
  }

  const handleTranscriptSubmit = (e) => {
    e.preventDefault()
    setIsEditingTranscript(false)
    setRecognizedTranscript(editedTranscript)
    setHasVoiceRecorded(true)

    // Re-extract agreement terms from edited transcript
    const extracted = parseAgreementSpeech(editedTranscript)
    if (Object.keys(extracted).length > 0) {
      setAgreement((prev) => ({
        ...prev,
        ...extracted,
        overtimeUnit: extracted.overtimeUnit || prev.overtimeUnit || 'hourly',
      }))
      if (activeSession) setHasUnsavedTermChanges(true)
    }
  }

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  // Phase 2: Save agreement session to real backend
  const handleProceed = async () => {
    // Require explicit confirmation if overtime unit is unconfirmed
    if (agreement.overtimeUnit === 'unconfirmed') {
      setClarificationError(t('contractorCreate.overtimeClarificationNotice'))
      return
    }

    setClarificationError(null)
    setSessionError(null)
    setIsCreatingSession(true)

    try {
      const API_BASE = getApiBaseUrl()
      const payload = {
        dailyWage: agreement.dailyWage,
        workingHours: agreement.workingHours,
        overtime: agreement.overtime,
        overtimeUnit: agreement.overtimeUnit,
        paymentSchedule: agreement.paymentSchedule,
        scopeOfWork: agreement.scopeOfWork,
        contractorLanguage: contractorLang,
        workerLanguage: workerLang,
        transcript: hasVoiceRecorded ? recognizedTranscript : buildSentence(agreement),
        translatedText: translatedText,
        translatedAudioBase64: null, // text & audio url stored locally or base64 if available
      }

      const res = await fetch(`${API_BASE}/api/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(formatApiErrorMessage(errJson, res.status))
      }

      const session = await res.json()
      const shareableUrl = `${window.location.origin}/?session=${session.session_id}`
      const activeObj = {
        ...session,
        shareable_url: shareableUrl,
      }
      setActiveSession(activeObj)
      setHasUnsavedTermChanges(false)

      if (onShareWithWorker) {
        onShareWithWorker({
          ...agreement,
          sessionId: session.session_id,
          shareableUrl: shareableUrl,
          agreementVersion: session.agreement_version,
          isFullyConfirmed: session.is_mutually_confirmed,
          unresolvedTerms: agreement.overtimeUnit === 'undecided' ? ['overtime'] : [],
        }, false)
      }
    } catch (err) {
      console.error('Session creation error:', err)
      setSessionError(`Could not save session: ${err.message}. Please verify the backend is running.`)
    } finally {
      setIsCreatingSession(false)
    }
  }

  // Phase 4: Synchronize contractor view by polling worker responses every 3.5 seconds
  useEffect(() => {
    if (!activeSession?.session_id) return

    let isMounted = true
    const pollWorkerResponses = async () => {
      try {
        const API_BASE = getApiBaseUrl()
        const res = await fetch(`${API_BASE}/api/sessions/${activeSession.session_id}/responses`)
        if (!res.ok) return
        const data = await res.json()
        if (isMounted) {
          setWorkerResponses(data.responses || [])
          setLatestResponse(data.latest_response || null)
          if (data.session_status && data.session_status !== activeSession.status) {
            setActiveSession((prev) => (prev ? { ...prev, status: data.session_status } : prev))
          }
        }
      } catch (err) {
        // Polling gracefully ignores transient network hitches
        console.warn('Worker response polling error:', err)
      }
    }

    // Immediate initial poll
    pollWorkerResponses()
    const interval = setInterval(pollWorkerResponses, 3500)

    return () => {
      isMounted = false
      clearInterval(interval)
    }
  }, [activeSession?.session_id, activeSession?.status])

  // Send contractor response to worker question or change request
  const handleSendContractorReply = async () => {
    if (!contractorReplyText.trim() || !activeSession?.session_id) return
    setIsSubmittingReply(true)
    setReplyStatus(null)
    try {
      const API_BASE = getApiBaseUrl()
      const res = await fetch(`${API_BASE}/api/sessions/${activeSession.session_id}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: contractorReplyText.trim(),
          responseId: latestResponse?.id || null,
          targetLanguage: activeSession?.worker_language || workerLang || 'hi',
          contractorLanguage: activeSession?.contractor_language || contractorLang || 'te',
        }),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(formatApiErrorMessage(errJson, res.status))
      }
      const data = await res.json()
      setLatestResponse(data)
      setContractorReplyText('')
      setReplyStatus('Reply sent to worker with voice synthesis!')
    } catch (err) {
      console.error('Contractor reply error:', err)
      setReplyStatus(`Error: ${err.message}`)
    } finally {
      setIsSubmittingReply(false)
    }
  }

  // Update session terms when contractor modifies terms of an already shared agreement
  const handleUpdateSession = async () => {
    if (!activeSession?.session_id) return
    setIsUpdatingSession(true)
    setSessionError(null)

    try {
      const API_BASE = getApiBaseUrl()
      const payload = {
        dailyWage: agreement.dailyWage,
        workingHours: agreement.workingHours,
        overtime: agreement.overtime,
        overtimeUnit: agreement.overtimeUnit,
        paymentSchedule: agreement.paymentSchedule,
        scopeOfWork: agreement.scopeOfWork,
      }

      const res = await fetch(`${API_BASE}/api/sessions/${activeSession.session_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(formatApiErrorMessage(errJson, res.status))
      }

      const updated = await res.json()
      setActiveSession((prev) => ({
        ...prev,
        ...updated,
        shareable_url: `${window.location.origin}/?session=${updated.session_id}`,
      }))
      setHasUnsavedTermChanges(false)
      setLatestResponse(null) // old response is now stale
    } catch (err) {
      setSessionError(`Could not update agreement terms: ${err.message}`)
    } finally {
      setIsUpdatingSession(false)
    }
  }

  // Copy shareable worker link to clipboard
  const handleCopyLink = () => {
    if (!activeSession?.shareable_url) return
    navigator.clipboard.writeText(activeSession.shareable_url)
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 2500)
  }

  // Cleanup on unmount
  useEffect(() => {
    const audioEl = audioPlayerRef.current
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop()
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
      }
      if (audioEl) {
        audioEl.pause()
      }
    }
  }, [])

  return (
    <div className="flex flex-col justify-between min-h-full p-6 sm:p-10 lg:p-12 xl:p-14 max-w-2xl mx-auto w-full">
      {/* Hidden audio player for translated voice output */}
      <audio
        ref={audioPlayerRef}
        src={translatedAudioUrl || undefined}
        onPlay={() => setIsPlayingAudio(true)}
        onEnded={() => setIsPlayingAudio(false)}
        onPause={() => setIsPlayingAudio(false)}
        onError={() => setIsPlayingAudio(false)}
        className="hidden"
      />

      {/* Top Bar with Navigation & Language Switcher */}
      <div className="flex items-center justify-between pb-6 sm:pb-8 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs sm:text-sm font-medium text-[#6B635B] hover:text-[#1F1A17] hover:bg-[#F2ECE3] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{activeSession ? (t('contractorDashboard.backToAgreements') || t('contractorDashboard.title') || 'Back to Agreements') : t('common.back')}</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8177]">
            {t('contractorCreate.stepIndicator')}
          </span>
          <LanguageSwitcher />
        </div>
      </div>

      {/* Main Content Body */}
      <div className="my-auto py-2 space-y-7">
        {/* Step Progress Line: 3 of 3 (Full Orange) */}
        <div>
          <div className="flex items-center gap-1.5 w-36">
            <div className="h-1 flex-1 rounded-full bg-[#E75D2E]" />
            <div className="h-1 flex-1 rounded-full bg-[#E75D2E]" />
            <div className="h-1 flex-1 rounded-full bg-[#E75D2E]" />
          </div>
        </div>

        {/* Heading & Subtitle */}
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl lg:text-4xl font-normal text-[#1E1916] tracking-tight leading-tight">
            {t('contractorCreate.heading')}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#756D65] leading-relaxed">
            {t('contractorCreate.subheading')}
          </p>
        </div>

        {/* 1. Voice Assistant Recording Card */}
        <section className="bg-white rounded-3xl p-6 sm:p-7 border border-[#E9E1D6] shadow-xs relative overflow-hidden">
          <div className="flex flex-col items-center text-center">
            {/* Multilingual Pipeline Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FDF0EB] text-[#E75D2E] text-xs font-semibold mb-4 border border-[#FAD7CC]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {sourceMeta.nativeName || sourceMeta.name} ({sourceLanguageCode}) ➔ {targetMeta.nativeName || targetMeta.name} ({targetLanguageCode})
              </span>
            </div>

            {/* Prominent Microphone / Processing Button */}
            <div className="relative my-2">
              {isRecording && (
                <div className="absolute inset-0 rounded-full bg-[#E75D2E]/25 animate-ping" />
              )}
              {isProcessing && (
                <div className="absolute inset-0 rounded-full bg-[#E75D2E]/20 animate-pulse" />
              )}

              <button
                type="button"
                onClick={toggleRecording}
                disabled={isProcessing}
                className={`relative z-10 w-20 h-20 sm:w-22 sm:h-22 rounded-full flex flex-col items-center justify-center transition-all duration-300 shadow-md cursor-pointer focus:outline-hidden focus:ring-4 focus:ring-[#E75D2E]/30 ${isRecording
                  ? 'bg-[#E75D2E] text-white scale-105'
                  : isProcessing
                    ? 'bg-[#FDF0EB] border-2 border-[#E75D2E] text-[#E75D2E] opacity-90 cursor-wait'
                    : 'bg-gradient-to-br from-[#FFF5F0] to-[#FCE5D8] border-2 border-[#E75D2E] text-[#E75D2E] hover:scale-105'
                  }`}
                aria-label={isRecording ? 'Stop Recording' : 'Start Recording'}
              >
                {isProcessing ? (
                  <Loader2 className="w-8 h-8 stroke-[2.2] animate-spin text-[#E75D2E]" />
                ) : isRecording ? (
                  <Square className="w-7 h-7 fill-white stroke-none" />
                ) : (
                  <Mic className="w-8 h-8 stroke-[2.2]" />
                )}
              </button>
            </div>

            {/* Status & Timer */}
            <div className="mt-3">
              {isProcessing ? (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#E75D2E] flex items-center justify-center gap-1.5">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t('contractorCreate.processing')}</span>
                  </p>
                  <p className="text-xs text-[#7A7168]">
                    {t('contractorCreate.processingSub', { targetLang: targetMeta.name })}
                  </p>
                </div>
              ) : isRecording ? (
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFEFEA] text-[#E75D2E] font-mono text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-[#E75D2E] animate-ping" />
                    <span>{formatTimer(recordingSeconds)}</span>
                  </div>
                  <p className="text-xs text-[#2A2420] font-medium">
                    {t('contractorCreate.micListening')}
                  </p>
                  <p className="text-[11px] text-[#8C8379]">
                    {t('contractorCreate.micActiveNotice')}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#1F1A17]">
                    {t('contractorCreate.micPrompt')}
                  </p>
                  <p className="text-xs text-[#7A7168] max-w-sm">
                    {t('contractorCreate.micHint')}
                  </p>
                </div>
              )}
            </div>

            {/* Stop button when recording */}
            {isRecording && (
              <button
                type="button"
                onClick={stopRecording}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#1F1A17] hover:bg-black text-white text-xs font-medium transition-colors cursor-pointer shadow-sm"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{t('contractorCreate.micStop')}</span>
              </button>
            )}

            {/* Speech error or unsupported fallback notice */}
            {speechError && (
              <div className="mt-4 w-full p-3.5 rounded-xl bg-[#FFF6F3] border border-[#FAD7CC] text-[#9A3515] text-xs flex items-start gap-2.5 text-left">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1 flex-1">
                  <span className="font-semibold block">Notice</span>
                  <span>{speechError}</span>
                </div>
              </div>
            )}
            {!recorderSupported && !speechError && (
              <div className="mt-4 w-full p-3 rounded-xl bg-[#F8F5EE] border border-[#EBE3D7] text-[#696157] text-xs flex items-center gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0 text-[#E75D2E]" />
                <span>{t('contractorCreate.micUnsupported')}</span>
              </div>
            )}
          </div>

          {/* 1A. Recognized Speech Box (Contractor's Original Language) */}
          {recognizedTranscript && (
            <div className="mt-5 pt-4 border-t border-[#F0EAE1]">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8C8379] flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[#E75D2E]" />
                  <span>
                    {t('contractorCreate.speechRecognizedTitle')} ({sourceMeta.name})
                  </span>
                </span>
                {!isEditingTranscript && (
                  <button
                    type="button"
                    onClick={startEditing}
                    className="text-xs font-medium text-[#E75D2E] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>{t('contractorCreate.speechEditBtn')}</span>
                  </button>
                )}
              </div>

              {isEditingTranscript ? (
                <form onSubmit={handleTranscriptSubmit} className="space-y-2">
                  <textarea
                    value={editedTranscript}
                    onChange={(e) => setEditedTranscript(e.target.value)}
                    rows={3}
                    className="w-full text-xs sm:text-sm p-3 rounded-xl border border-[#E75D2E] bg-[#FFFBF8] text-[#1E1916] focus:outline-hidden focus:ring-2 focus:ring-[#E75D2E]/30"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingTranscript(false)}
                      className="px-3 py-1.5 rounded-lg border border-[#D5CCC1] text-[#6E645A] text-xs font-medium hover:bg-[#F5EDE3] cursor-pointer"
                    >
                      {t('contractorCreate.cancelEdit')}
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-[#E75D2E] hover:bg-[#D25023] text-white text-xs font-medium cursor-pointer"
                    >
                      {t('contractorCreate.applyTerms')}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="text-xs sm:text-sm text-[#2E2824] bg-[#FAF7F2] p-3 rounded-xl border border-[#ECE5DB] italic leading-relaxed">
                  "{recognizedTranscript}"
                </p>
              )}
            </div>
          )}

          {/* 1B. Worker's Translation & Playable Synthesized Audio */}
          {(translatedText || translatedAudioUrl) && (
            <div className="mt-4 pt-4 border-t border-[#F0EAE1] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1B6CA8] flex items-center gap-1.5">
                  <Languages className="w-3.5 h-3.5" />
                  <span>
                    {t('contractorCreate.workerTranslationTitle', { targetLang: targetMeta.name })}
                  </span>
                </span>

                {/* Audio Playback button */}
                {translatedAudioUrl && (
                  <button
                    type="button"
                    onClick={toggleAudioPlayback}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer shadow-xs ${isPlayingAudio
                      ? 'bg-[#E75D2E] text-white'
                      : 'bg-[#FDF0EB] hover:bg-[#FCE5D8] text-[#E75D2E] border border-[#FAD7CC]'
                      }`}
                    title="Play synthesized speech"
                  >
                    {isPlayingAudio ? (
                      <>
                        <Pause className="w-3.5 h-3.5 fill-current" />
                        <span>{t('contractorCreate.pauseAudio')}</span>
                        <span className="flex items-end gap-0.5 h-2.5 ml-1">
                          <span className="w-0.5 h-2.5 bg-white animate-pulse" />
                          <span className="w-0.5 h-1.5 bg-white animate-pulse delay-75" />
                          <span className="w-0.5 h-2.5 bg-white animate-pulse delay-150" />
                        </span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{t('contractorCreate.listenWorkerAudio')}</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {translatedText && (
                <p className="text-xs sm:text-sm text-[#1A4269] bg-[#F2F7FD] p-3 rounded-xl border border-[#D8E6F5] leading-relaxed">
                  "{translatedText}"
                </p>
              )}
            </div>
          )}
        </section>

        {/* 2. Review Extracted Details */}
        <section className="bg-white rounded-3xl p-6 sm:p-7 border border-[#E9E1D6] shadow-xs">
          {/* Header */}
          <div className="pb-4 border-b border-[#F0EAE1]">
            <h3 className="font-semibold text-base sm:text-lg text-[#1F1A17] mb-1.5">
              {t('contractorCreate.reviewHeading')}
            </h3>
            <p className="text-xs text-[#7B7269]">
              {t('contractorCreate.reviewSubtitle')}
            </p>
          </div>

          {/* Table Header: Agreement Term | Value */}
          <div className="flex items-center justify-between py-2.5 text-[11px] font-semibold text-[#8C8379] uppercase tracking-wider border-b border-[#F0EAE1]">
            <span>{t('contractorCreate.termHeader')}</span>
            <span>{t('contractorCreate.valueHeader')}</span>
          </div>

          {/* Structured Editable Fields List */}
          <div className="divide-y divide-[#F2ECE3]">
            {/* 1. Daily Wage */}
            <div className="py-3.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="text-sm font-semibold text-[#1F1A17] block">
                  {t('contractorCreate.dailyWage')}
                </span>
                <span className="text-[11px] text-[#8C8379]">Standard day pay</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustWage(-50)}
                  className="w-7 h-7 rounded-lg bg-[#F5EDE3] hover:bg-[#EFE4D7] text-[#5A4F46] flex items-center justify-center transition-colors cursor-pointer"
                  title="Minus ₹50"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#7E746A]">
                    ₹
                  </span>
                  <input
                    type="number"
                    value={agreement.dailyWage}
                    onChange={(e) => handleFieldChange('dailyWage', e.target.value)}
                    className="w-24 text-right pr-3 pl-6 py-1.5 text-sm font-bold text-[#1F1A17] bg-[#FAF7F2] rounded-xl border border-[#E3DBD0] focus:outline-hidden focus:border-[#E75D2E] focus:ring-2 focus:ring-[#E75D2E]/20"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => adjustWage(50)}
                  className="w-7 h-7 rounded-lg bg-[#F5EDE3] hover:bg-[#EFE4D7] text-[#5A4F46] flex items-center justify-center transition-colors cursor-pointer"
                  title="Plus ₹50"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 2. Working Hours */}
            <div className="py-3.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="text-sm font-semibold text-[#1F1A17] block">
                  {t('contractorCreate.workingHours')}
                </span>
                <span className="text-[11px] text-[#8C8379]">Hours per shift</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustHours(-1)}
                  className="w-7 h-7 rounded-lg bg-[#F5EDE3] hover:bg-[#EFE4D7] text-[#5A4F46] flex items-center justify-center transition-colors cursor-pointer"
                  title="Minus 1 hour"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div className="relative">
                  <input
                    type="number"
                    value={agreement.workingHours}
                    onChange={(e) => handleFieldChange('workingHours', e.target.value)}
                    className="w-20 text-center py-1.5 text-sm font-bold text-[#1F1A17] bg-[#FAF7F2] rounded-xl border border-[#E3DBD0] focus:outline-hidden focus:border-[#E75D2E] focus:ring-2 focus:ring-[#E75D2E]/20"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => adjustHours(1)}
                  className="w-7 h-7 rounded-lg bg-[#F5EDE3] hover:bg-[#EFE4D7] text-[#5A4F46] flex items-center justify-center transition-colors cursor-pointer"
                  title="Plus 1 hour"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 3. Overtime with Unit Ambiguity Clarification */}
            <div className="py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#1F1A17] block">
                      {t('contractorCreate.overtime')}
                    </span>
                    {agreement.overtimeUnit === 'unconfirmed' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#FFF0EB] text-[#C84518] border border-[#FAD7CC]">
                        <AlertCircle className="w-3 h-3" />
                        <span>{t('contractorCreate.overtimeUnconfirmedBadge')}</span>
                      </span>
                    )}
                    {agreement.overtimeUnit === 'undecided' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#FFF8EB] text-[#B5730B] border border-[#FCE6B8]">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{t('contractorCreate.overtimeUndecidedBadge')}</span>
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[#8C8379] block">
                    {agreement.overtimeUnit === 'hourly'
                      ? 'Hourly extra rate (/hr)'
                      : agreement.overtimeUnit === 'fixed'
                        ? 'Fixed lump-sum overtime'
                        : agreement.overtimeUnit === 'undecided'
                          ? 'Term marked as not yet decided'
                          : 'Unspecified rate unit (requires confirmation)'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {agreement.overtimeUnit === 'undecided' ? (
                    <div className="py-1.5 px-3 text-xs font-semibold text-[#92400E] bg-[#FFFBEB] rounded-xl border border-[#FDE68A]">
                      {t('contractorCreate.overtimeUnitUndecided')}
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => adjustOvertime(-25)}
                        className="w-7 h-7 rounded-lg bg-[#F5EDE3] hover:bg-[#EFE4D7] text-[#5A4F46] flex items-center justify-center transition-colors cursor-pointer"
                        title="Minus ₹25"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#7E746A]">
                          ₹
                        </span>
                        <input
                          type="number"
                          value={agreement.overtime}
                          onChange={(e) => handleFieldChange('overtime', e.target.value)}
                          className={`w-28 text-right pr-3 pl-6 py-1.5 text-sm font-bold text-[#1F1A17] bg-[#FAF7F2] rounded-xl border focus:outline-hidden focus:ring-2 ${agreement.overtimeUnit === 'unconfirmed'
                            ? 'border-[#E75D2E] ring-1 ring-[#E75D2E]/20 bg-[#FFFBF8]'
                            : 'border-[#E3DBD0] focus:border-[#E75D2E] focus:ring-[#E75D2E]/20'
                            }`}
                        />
                        <span className="text-[11px] text-[#8C8379] pl-1.5">
                          {agreement.overtimeUnit === 'hourly'
                            ? '/hr'
                            : agreement.overtimeUnit === 'fixed'
                              ? 'total'
                              : '?'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => adjustOvertime(25)}
                        className="w-7 h-7 rounded-lg bg-[#F5EDE3] hover:bg-[#EFE4D7] text-[#5A4F46] flex items-center justify-center transition-colors cursor-pointer"
                        title="Plus ₹25"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Unit Toggle Buttons */}
              <div className="flex items-center gap-1.5 pt-1">
                <span className="text-[11px] text-[#8C8379] font-medium mr-1">
                  {t('contractorCreate.overtimeUnitLabel')}:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    handleFieldChange('overtimeUnit', 'hourly')
                    setClarificationError(null)
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${agreement.overtimeUnit === 'hourly'
                    ? 'bg-[#E75D2E] text-white shadow-xs'
                    : 'bg-[#F2ECE3] text-[#6E645A] hover:bg-[#EAE2D7]'
                    }`}
                >
                  {t('contractorCreate.overtimeUnitHourly')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleFieldChange('overtimeUnit', 'fixed')
                    setClarificationError(null)
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${agreement.overtimeUnit === 'fixed'
                    ? 'bg-[#E75D2E] text-white shadow-xs'
                    : 'bg-[#F2ECE3] text-[#6E645A] hover:bg-[#EAE2D7]'
                    }`}
                >
                  {t('contractorCreate.overtimeUnitFixed')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleFieldChange('overtimeUnit', 'undecided')
                    setClarificationError(null)
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${agreement.overtimeUnit === 'undecided'
                    ? 'bg-[#D97706] text-white shadow-xs'
                    : 'bg-[#F2ECE3] text-[#6E645A] hover:bg-[#EAE2D7]'
                    }`}
                >
                  {t('contractorCreate.overtimeUnitUndecided')}
                </button>
              </div>

              {/* Clarification Prompt Card when Overtime Unit is Unconfirmed */}
              {agreement.overtimeUnit === 'unconfirmed' && (
                <div className="mt-2.5 p-3.5 rounded-2xl bg-[#FFF6F2] border border-[#FAD7CC] text-xs space-y-2.5">
                  <div className="flex items-start gap-2 text-[#9A3515]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#E75D2E]" />
                    <div className="space-y-0.5">
                      <p className="font-semibold text-xs text-[#9A3515]">
                        {t('contractorCreate.overtimeClarificationTitle')}
                      </p>
                      <p className="text-[11px] text-[#7A3E2C] leading-relaxed">
                        {t('contractorCreate.overtimeClarificationPrompt', {
                          amount: agreement.overtime || 0,
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        handleFieldChange('overtimeUnit', 'hourly')
                        setClarificationError(null)
                      }}
                      className="px-3 py-2 rounded-xl border border-[#E75D2E] bg-white text-[#E75D2E] hover:bg-[#FDF0EB] text-xs font-semibold transition-all cursor-pointer shadow-xs text-center"
                    >
                      ✓ {t('contractorCreate.overtimeUnitHourly')}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleFieldChange('overtimeUnit', 'fixed')
                        setClarificationError(null)
                      }}
                      className="px-3 py-2 rounded-xl border border-[#D8C7B8] bg-white text-[#4A3E34] hover:bg-[#FAF7F2] text-xs font-semibold transition-all cursor-pointer shadow-xs text-center"
                    >
                      {t('contractorCreate.overtimeUnitFixed')}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleFieldChange('overtimeUnit', 'undecided')
                        setClarificationError(null)
                      }}
                      className="px-3 py-2 rounded-xl border border-[#D8C7B8] bg-white text-[#7A6E63] hover:bg-[#FAF7F2] text-xs font-semibold transition-all cursor-pointer shadow-xs text-center"
                    >
                      {t('contractorCreate.overtimeUnitUndecided')}
                    </button>
                  </div>
                </div>
              )}

              {/* Unresolved Notice when 'Not yet decided' is explicitly selected */}
              {agreement.overtimeUnit === 'undecided' && (
                <div className="mt-2.5 p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#D97706]" />
                  <span>{t('contractorCreate.overtimeUndecidedNotice')}</span>
                </div>
              )}
            </div>

            {/* 4. Payment Schedule */}
            <div className="py-3.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="text-sm font-semibold text-[#1F1A17] block">
                  {t('contractorCreate.payment')}
                </span>
                <span className="text-[11px] text-[#8C8379]">Disbursement day</span>
              </div>
              <div>
                <select
                  value={agreement.paymentSchedule}
                  onChange={(e) => handleFieldChange('paymentSchedule', e.target.value)}
                  className="py-1.5 px-3 text-sm font-semibold text-[#1F1A17] bg-[#FAF7F2] rounded-xl border border-[#E3DBD0] focus:outline-hidden focus:border-[#E75D2E] focus:ring-2 focus:ring-[#E75D2E]/20 cursor-pointer"
                >
                  <option value="Every Saturday">Every Saturday</option>
                  <option value="Weekly">Weekly</option>
                  <option value="Daily">Daily</option>
                  <option value="Monthly">Monthly</option>
                </select>
              </div>
            </div>

            {/* 5. Scope of Work */}
            <div className="py-3.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="text-sm font-semibold text-[#1F1A17] block">
                  {t('contractorCreate.scopeOfWork')}
                </span>
                <span className="text-[11px] text-[#8C8379]">Work description</span>
              </div>
              <div>
                <input
                  type="text"
                  value={agreement.scopeOfWork}
                  onChange={(e) => handleFieldChange('scopeOfWork', e.target.value)}
                  placeholder={t('contractorCreate.scopePlaceholder')}
                  className="w-48 text-right py-1.5 px-3 text-sm font-semibold text-[#1F1A17] bg-[#FAF7F2] rounded-xl border border-[#E3DBD0] focus:outline-hidden focus:border-[#E75D2E] focus:ring-2 focus:ring-[#E75D2E]/20"
                />
              </div>
            </div>
          </div>

          {/* Bottom subtle confirmation caption */}
          <div className="mt-4 pt-3 border-t border-[#F0EAE1] flex items-center gap-2 text-xs text-[#7A7168]">
            <div className="w-5 h-5 rounded-full bg-[#E5F5EC] text-[#227B4E] flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            </div>
            <span>{t('contractorCreate.correctionsNotice')}</span>
          </div>
        </section>

        {/* Phase 2: Session Sharing & Live Response Monitoring Panel */}
        {activeSession && (
          <section className="bg-white rounded-2xl p-5 sm:p-6 border-2 border-[#E75D2E]/30 shadow-sm space-y-4 animate-fadeIn">
            <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-[#F0EAE1]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#E5F5EC] text-[#227B4E] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#1E1916]">Shared Agreement Session Active</h3>
                  <p className="text-[11px] text-[#786E64]">Live updates active</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full bg-[#F5EFE6] text-[#635749] border border-[#E3DBD0]">
                  #{activeSession.session_id}
                </span>
                <span className="text-[11px] font-semibold px-2 py-1 rounded-full bg-[#FFF5F0] text-[#E75D2E] border border-[#FAD7CC]">
                  v{activeSession.agreement_version}
                </span>
              </div>
            </div>

            {/* Shareable Link Box */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#544C44] block">
                Shareable Worker Link (Telugu ➔ Hindi/English):
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={activeSession.shareable_url}
                  className="flex-1 text-xs sm:text-sm font-mono p-2.5 rounded-xl border border-[#DFD6CA] bg-[#FAF8F5] text-[#2E2822] truncate select-all focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="shrink-0 px-3.5 py-2.5 rounded-xl bg-[#E75D2E] hover:bg-[#D25023] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all shadow-xs"
                >
                  {linkCopied ? (
                    <>
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
                <a
                  href={activeSession.shareable_url}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 p-2.5 rounded-xl border border-[#DFD6CA] hover:bg-[#F2ECE3] text-[#544C44] text-xs font-semibold flex items-center justify-center cursor-pointer transition-colors"
                  title="Open worker view in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>

            {/* Live Worker Status Card */}
            <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#EBE3D7] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#8A8177]">
                  Worker Live Status
                </span>
                <div className="flex items-center gap-1.5 text-[11px] text-[#7A7167]">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E75D2E] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#E75D2E]"></span>
                  </span>
                  <span>Polling every 3.5s</span>
                </div>
              </div>

              {/* Status Display: Awaiting */}
              {activeSession.status === 'awaiting_worker_response' && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E]">
                  <Loader2 className="w-4 h-4 mt-0.5 animate-spin shrink-0 text-[#D97706]" />
                  <div className="text-xs">
                    <span className="font-bold block">Awaiting Worker Response</span>
                    <span className="text-[11px] text-[#78350F] block mt-0.5">
                      Share the link above with the worker on phone or browser. This screen updates automatically when they reply.
                    </span>
                  </div>
                </div>
              )}

              {/* Status Display: Understood */}
              {activeSession.status === 'understood' && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534]">
                  <CheckCircle2 className="w-5 h-5 shrink-0 text-[#22C55E]" />
                  <div className="text-xs">
                    <span className="font-bold block text-sm">Worker Understood Agreement</span>
                    <span className="text-[11px] text-[#14532D] block mt-0.5">
                      {latestResponse?.message || 'The worker reviewed all conditions in their own language and confirmed understanding.'}
                    </span>
                    {activeSession.is_overtime_unresolved && (
                      <span className="inline-block mt-1 font-semibold text-[10px] text-[#9A3515] bg-[#FFF0EB] px-2 py-0.5 rounded-full border border-[#FAD7CC]">
                        ⚠️ Overtime unit remains unconfirmed / unresolved
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Status Display: Question Received */}
              {activeSession.status === 'question_received' && (
                <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] space-y-2.5 animate-fadeIn">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="w-5 h-5 shrink-0 text-[#3B82F6]" />
                    <span className="font-bold text-sm">Worker Has a Question</span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-white border border-[#DBEAFE] text-xs space-y-1">
                    <div className="font-semibold text-[#1E3A8A]">
                      &ldquo;{latestResponse?.translated_message || latestResponse?.message || 'Worker recorded a question regarding the work terms.'}&rdquo;
                    </div>
                    {latestResponse?.translated_message && latestResponse.translated_message !== latestResponse.message && (
                      <div className="text-[11px] text-[#64748B] italic">
                        Original ({activeSession.worker_language}): &ldquo;{latestResponse.message}&rdquo;
                      </div>
                    )}
                  </div>

                  {latestResponse?.audio_base64 && (
                    <button
                      type="button"
                      onClick={() => {
                        const a = new Audio(`data:audio/wav;base64,${latestResponse.audio_base64}`)
                        a.play()
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-[#DBEAFE] hover:bg-[#BFDBFE] text-[#1E40AF] font-medium text-[11px] flex items-center gap-1.5 cursor-pointer w-fit"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Play Worker's Voice Question</span>
                    </button>
                  )}

                  {/* Contractor Reply Box */}
                  <div className="pt-2 border-t border-[#DBEAFE] space-y-2">
                    <label className="block text-[11px] font-bold text-[#1E3A8A] uppercase tracking-wider">
                      Reply to Worker
                    </label>
                    <textarea
                      value={contractorReplyText}
                      onChange={(e) => setContractorReplyText(e.target.value)}
                      placeholder="Type your reply to the worker (e.g. हाँ, हर अतिरिक्त घंटे के लिए 100 रुपये मिलेंगे।)..."
                      rows={2}
                      className="w-full text-xs p-2.5 rounded-lg border border-[#BFDBFE] bg-white text-[#1E1916] focus:outline-hidden focus:ring-2 focus:ring-[#3B82F6]/30"
                    />
                    <div className="flex items-center justify-between gap-2">
                      {replyStatus && (
                        <span className="text-[11px] font-medium text-[#16A34A]">{replyStatus}</span>
                      )}
                      <button
                        type="button"
                        onClick={handleSendContractorReply}
                        disabled={isSubmittingReply || !contractorReplyText.trim()}
                        className="ml-auto px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5 disabled:opacity-50 shadow-2xs"
                      >
                        {isSubmittingReply ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>{isSubmittingReply ? 'Sending Reply...' : 'Send Reply to Worker'}</span>
                      </button>
                    </div>
                    {latestResponse?.contractor_reply && (
                      <div className="p-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-[11px] space-y-0.5">
                        <span className="font-bold block">Your Latest Reply Sent:</span>
                        <p>&ldquo;{latestResponse.contractor_reply}&rdquo;</p>
                        {latestResponse.contractor_reply_translated && latestResponse.contractor_reply_translated !== latestResponse.contractor_reply && (
                          <p className="text-[10px] text-[#65A30D] italic">
                            Worker heard ({activeSession.worker_language}): &ldquo;{latestResponse.contractor_reply_translated}&rdquo;
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Status Display: Changes Requested */}
              {activeSession.status === 'changes_requested' && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                  <AlertCircle className="w-5 h-5 shrink-0 text-[#EF4444]" />
                  <div className="text-xs flex-1">
                    <span className="font-bold block text-sm">Worker Requested Changes</span>
                    {latestResponse?.selected_terms && latestResponse.selected_terms.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap my-1.5">
                        <span className="text-[10px] font-semibold text-[#7F1D1D]">Renegotiate:</span>
                        {latestResponse.selected_terms.map((term) => (
                          <span
                            key={term}
                            className="px-2 py-0.5 rounded-full bg-white border border-[#FCA5A5] font-semibold text-[10px] uppercase text-[#B91C1C]"
                          >
                            {term}
                          </span>
                        ))}
                      </div>
                    )}
                    {latestResponse?.message && (
                      <p className="p-2 rounded-md bg-white border border-[#FEE2E2] text-[#7F1D1D] text-xs">
                        &ldquo;{latestResponse.message}&rdquo;
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Invalidation Alert if Contractor adjusted terms after creating session */}
            {hasUnsavedTermChanges && (
              <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                  <span>Agreement terms were modified after sharing!</span>
                </div>
                <p className="text-[11px] text-[#78350F]">
                  Click below to update the backend session to Version {activeSession.agreement_version + 1}. This will invalidate older worker responses and prompt the worker to review your new terms.
                </p>
                <button
                  type="button"
                  onClick={handleUpdateSession}
                  disabled={isUpdatingSession}
                  className="w-full py-2.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {isUpdatingSession ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>Publish Version {activeSession.agreement_version + 1} & Notify Worker</span>
                </button>
              </div>
            )}

            {/* Action to proceed to Dual Session View */}
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (onShareWithWorker) {
                    onShareWithWorker({
                      ...agreement,
                      sessionId: activeSession.session_id,
                      shareableUrl: activeSession.shareable_url,
                      agreementVersion: activeSession.agreement_version,
                      isFullyConfirmed: activeSession.is_mutually_confirmed,
                      unresolvedTerms: agreement.overtimeUnit === 'undecided' ? ['overtime'] : [],
                    }, true)
                  }
                }}
                className="w-full py-3.5 rounded-xl bg-[#2C241E] hover:bg-[#1E1916] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>View Live Shared Session Preview</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        )}

        {/* Primary CTA: Share Agreement with Worker */}
        <div className="pt-2 space-y-2">
          {/* Session Creation Error banner */}
          {sessionError && (
            <div className="p-3.5 rounded-xl bg-[#FFF6F3] border border-[#FAD7CC] text-[#9A3515] text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#E75D2E]" />
              <span className="font-semibold">{sessionError}</span>
            </div>
          )}

          {/* Unconfirmed error banner blocking share */}
          {clarificationError && (
            <div className="p-3.5 rounded-xl bg-[#FFF6F3] border border-[#FAD7CC] text-[#9A3515] text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#E75D2E]" />
              <span className="font-semibold">{clarificationError}</span>
            </div>
          )}

          {/* Notice when term is undecided */}
          {agreement.overtimeUnit === 'undecided' && (
            <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E] flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#D97706]" />
              <span>{t('contractorCreate.unresolvedNotice')}</span>
            </div>
          )}

          {!activeSession && (
            <button
              type="button"
              onClick={handleProceed}
              disabled={isCreatingSession}
              className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl sm:rounded-2xl bg-[#E75D2E] hover:bg-[#D25023] active:bg-[#BC441A] text-white font-medium sm:font-semibold text-base sm:text-lg shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer focus:outline-hidden focus:ring-3 focus:ring-[#E75D2E]/40 group disabled:opacity-60"
            >
              {isCreatingSession ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Saving Agreement Session...</span>
                </>
              ) : (
                <>
                  <span>{t('contractorCreate.shareWithWorker')}</span>
                  <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Bottom spacer */}
      <div className="pt-6 text-center shrink-0">
        <p className="text-xs text-[#9E958C]">
          Voice terms are transcribed and converted to an agreement for both parties.
        </p>
      </div>
    </div>
  )
}
