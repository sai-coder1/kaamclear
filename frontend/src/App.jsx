import { useState, useEffect } from 'react'
import { LanguageProvider } from './context/LanguageContext'
import { EditorialHero } from './components/onboarding/EditorialHero'
import { LanguageStep } from './components/onboarding/LanguageStep'
import { RoleStep } from './components/onboarding/RoleStep'
import { ContractorHero } from './components/contractor/ContractorHero'
import { ContractorDashboard } from './components/contractor/ContractorDashboard'
import { ContractorAgreementCreation } from './components/contractor/ContractorAgreementCreation'
import { WorkerInterface } from './components/worker/WorkerInterface'
import { AgreementSessionPreview } from './components/session/AgreementSessionPreview'

const STORAGE_KEYS = {
  USER_ROLE: 'kaamclear_user_role',
  WORKER_SESSION_ID: 'kaamclear_worker_session_id',
  ACTIVE_STEP: 'kaamclear_active_step',
  ACTIVE_AGREEMENT: 'kaamclear_active_agreement',
}

function getInitialStep() {
  try {
    const params = new URLSearchParams(window.location.search)
    const sharedSession = params.get('session') || params.get('sessionId')

    // 1. Shared worker link containing ?session=... or ?sessionId=...
    // Must open the correct Worker Agreement directly without language/role onboarding (Requirement 5)
    if (sharedSession) {
      localStorage.setItem(STORAGE_KEYS.USER_ROLE, 'worker')
      localStorage.setItem(STORAGE_KEYS.WORKER_SESSION_ID, sharedSession)
      return 4
    }

    // Explicit query params (for testing or direct step links)
    const explicitStep = parseInt(params.get('step'), 10)
    if (explicitStep >= 1 && explicitStep <= 6) return explicitStep

    const roleParam = params.get('role')
    if (roleParam === 'contractor') return 3
    if (roleParam === 'worker') return 4

    // 2. Check if current page load is a browser reload/refresh of an ongoing session (Requirement 6)
    const navEntries = typeof window !== 'undefined' && window.performance?.getEntriesByType?.('navigation')
    const isReload =
      (navEntries && navEntries.length > 0 && navEntries[0].type === 'reload') ||
      (typeof window !== 'undefined' && window.performance?.navigation?.type === 1)

    if (isReload) {
      // In reload, restore active step from history state or sessionStorage
      const historyStep = window.history.state?.step
      if (typeof historyStep === 'number' && historyStep >= 1 && historyStep <= 6) {
        return historyStep
      }
      const sessionStep = parseInt(sessionStorage.getItem(STORAGE_KEYS.ACTIVE_STEP), 10)
      if (sessionStep >= 1 && sessionStep <= 6) {
        return sessionStep
      }
      // If reload happened with active agreement data preserved in sessionStorage, preserve Step 5
      const savedAgreement = sessionStorage.getItem(STORAGE_KEYS.ACTIVE_AGREEMENT)
      if (savedAgreement) {
        const savedRole = localStorage.getItem(STORAGE_KEYS.USER_ROLE)
        if (savedRole === 'worker') return 4
        return 5
      }
    }

    // 3. Fresh visit to the base URL (/):
    // Clear any transient active step/agreement from previous sessions
    try {
      sessionStorage.removeItem(STORAGE_KEYS.ACTIVE_STEP)
      sessionStorage.removeItem(STORAGE_KEYS.ACTIVE_AGREEMENT)
    } catch {
      // ignore
    }

    // A fresh visit to the base URL MUST show Language Selection (Step 1) first (Requirement 1)
    return 1
  } catch {
    return 1
  }
}

function MainContent() {
  const [currentStep, setCurrentStep] = useState(getInitialStep) // 1 = Language, 2 = Role, 3 = Contractor Dashboard, 4 = Worker Interface, 5 = Active Session, 6 = Contractor Agreement Create/Edit

  // State to pass extracted & corrected agreement terms to worker interface & shared session
  const [agreementData, setAgreementData] = useState(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEYS.ACTIVE_AGREEMENT)
      if (saved) return JSON.parse(saved)
    } catch {
      // ignore
    }
    return {
      dailyWage: 700,
      workingHours: 8,
      overtime: 100,
      overtimeUnit: 'unconfirmed', // Default to unconfirmed overtime to ensure clarification workflow is testable
      paymentSchedule: 'Every Saturday',
      scopeOfWork: 'Masonry & Plastering',
    }
  })

  // Synchronized step navigation with browser history support (Requirement 7 & 8)
  const navigateToStep = (newStep, replace = false) => {
    setCurrentStep((prevStep) => {
      if (prevStep === newStep) return prevStep
      try {
        if (newStep === 1) {
          sessionStorage.removeItem(STORAGE_KEYS.ACTIVE_STEP)
          sessionStorage.removeItem(STORAGE_KEYS.ACTIVE_AGREEMENT)
        } else {
          sessionStorage.setItem(STORAGE_KEYS.ACTIVE_STEP, newStep.toString())
        }

        if (replace) {
          window.history.replaceState({ step: newStep }, '')
        } else {
          window.history.pushState({ step: newStep }, '')
        }
      } catch {
        // Safe fallback for restricted or non-browser environments
      }
      return newStep
    })
  }

  // Handle browser back and forward button navigation (Requirement 7 & 8)
  useEffect(() => {
    try {
      if (!window.history.state || typeof window.history.state.step !== 'number') {
        window.history.replaceState({ step: currentStep }, '')
      }
    } catch {
      // ignore
    }

    const handlePopState = (event) => {
      const targetStep = event.state?.step
      if (typeof targetStep === 'number' && targetStep >= 1 && targetStep <= 6) {
        setCurrentStep(targetStep)
        try {
          if (targetStep === 1) {
            sessionStorage.removeItem(STORAGE_KEYS.ACTIVE_STEP)
          } else {
            sessionStorage.setItem(STORAGE_KEYS.ACTIVE_STEP, targetStep.toString())
          }
        } catch {
          // ignore
        }
      } else {
        // Sensible fallback when no state is recorded on back navigation
        const savedRole = localStorage.getItem(STORAGE_KEYS.USER_ROLE)
        if (savedRole === 'contractor') {
          // If contractor is on active session (5) or create screen (6), return to dashboard (3)
          setCurrentStep((curr) => (curr === 5 || curr === 6 ? 3 : curr))
        } else if (savedRole === 'worker') {
          setCurrentStep((curr) => (curr === 5 ? 4 : curr))
        } else {
          setCurrentStep(1)
        }
      }
    }

    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [currentStep])

  // Keep worker session ID stored in localStorage and active agreement in sessionStorage
  useEffect(() => {
    if (agreementData?.sessionId || agreementData?.session_id) {
      const sid = agreementData.sessionId || agreementData.session_id
      try {
        localStorage.setItem(STORAGE_KEYS.WORKER_SESSION_ID, sid)
        sessionStorage.setItem(STORAGE_KEYS.ACTIVE_AGREEMENT, JSON.stringify(agreementData))
      } catch {
        // ignore storage errors
      }
    }
  }, [agreementData])

  // Steps 1 & 2: Editorial split-screen onboarding layout
  if (currentStep === 1 || currentStep === 2) {
    return (
      <div className="min-h-screen w-full bg-[#FAF8F5] flex flex-col lg:grid lg:grid-cols-[48%_52%] xl:grid-cols-[46%_54%] lg:h-screen lg:max-h-screen lg:overflow-hidden">
        {/* Left Side: Editorial visual with dark atmospheric background & product branding */}
        <div className="w-full h-full min-h-[380px] lg:min-h-0 relative overflow-hidden">
          <EditorialHero className="h-full w-full" />
        </div>

        {/* Right Side: Clean, warm off-white onboarding card container */}
        <div className="w-full h-full min-h-0 bg-[#F8F4E9] overflow-y-auto flex flex-col">
          {currentStep === 1 ? (
            <LanguageStep onContinue={() => navigateToStep(2)} />
          ) : (
            <RoleStep
              onBack={() => navigateToStep(1)}
              onContinue={(role) => {
                try {
                  localStorage.setItem(STORAGE_KEYS.USER_ROLE, role)
                } catch {
                  // ignore
                }
                if (role === 'contractor') {
                  navigateToStep(3) // Route contractor directly to Contractor Dashboard (Requirement 1)
                } else {
                  navigateToStep(4) // Route worker directly to Worker Interface
                }
              }}
            />
          )}
        </div>
      </div>
    )
  }

  // Step 3: Contractor Dashboard ("My Agreements" loaded from SQLite)
  if (currentStep === 3) {
    return (
      <ContractorDashboard
        onCreateNew={() => {
          // Reset to clean default values for new agreement
          setAgreementData({
            dailyWage: 700,
            workingHours: 8,
            overtime: 100,
            overtimeUnit: 'hourly',
            paymentSchedule: 'Every Saturday',
            scopeOfWork: 'Masonry & Plastering',
            sessionId: null,
            session_id: null,
          })
          navigateToStep(6)
        }}
        onReopenAgreement={(session) => {
          // Reopen existing agreement with its actual saved data from SQLite and navigate to Active Work Agreement screen
          const reloadedData = {
            ...session,
            sessionId: session.session_id,
            session_id: session.session_id,
            dailyWage: session.daily_wage,
            daily_wage: session.daily_wage,
            workingHours: session.working_hours,
            working_hours: session.working_hours,
            overtime: session.overtime,
            overtimeUnit: session.overtime_unit,
            overtime_unit: session.overtime_unit,
            paymentSchedule: session.payment_schedule,
            payment_schedule: session.payment_schedule,
            scopeOfWork: session.scope_of_work,
            scope_of_work: session.scope_of_work,
            contractorLanguage: session.contractor_language,
            contractor_language: session.contractor_language,
            workerLanguage: session.worker_language,
            worker_language: session.worker_language,
            transcript: session.transcript,
            translatedText: session.translated_text,
            translated_text: session.translated_text,
            status: session.status,
            agreementVersion: session.agreement_version,
            agreement_version: session.agreement_version,
            is_mutually_confirmed: session.is_mutually_confirmed,
            is_overtime_unresolved: session.is_overtime_unresolved,
            latest_response: session.latest_response,
            shareableUrl: session.shareable_url,
            shareable_url: session.shareable_url,
          }
          setAgreementData(reloadedData)
          try {
            sessionStorage.setItem(STORAGE_KEYS.ACTIVE_AGREEMENT, JSON.stringify(reloadedData))
          } catch {
            // ignore
          }
          navigateToStep(5)
        }}
        onBack={() => navigateToStep(2)}
      />
    )
  }

  // Step 4: Dedicated Mobile-first Worker Interface (Review, Listen, Clarify, Respond)
  if (currentStep === 4) {
    return (
      <WorkerInterface
        agreement={agreementData}
        onBack={() => {
          const savedRole = localStorage.getItem(STORAGE_KEYS.USER_ROLE)
          if (savedRole === 'contractor') {
            navigateToStep(5)
          } else {
            navigateToStep(2)
          }
        }}
        onProceedToSession={() => navigateToStep(5)}
      />
    )
  }

  // Step 5: Active Work Agreement screen (Dual-language consensus & live terms)
  if (currentStep === 5) {
    return (
      <AgreementSessionPreview
        key={agreementData?.session_id || 'preview'}
        onRestartOnboarding={() => navigateToStep(1)}
        onBackToAgreements={() => navigateToStep(3)}
        onEditAgreement={() => navigateToStep(6)}
        onOpenWorkerReview={() => navigateToStep(4)}
        agreement={agreementData}
      />
    )
  }

  // Step 6: Contractor Agreement Creation / Edit screen (Voice-first + Editable review)
  return (
    <div className="min-h-screen w-full bg-[#FAF8F5] flex flex-col lg:grid lg:grid-cols-[48%_52%] xl:grid-cols-[46%_54%] lg:h-screen lg:max-h-screen lg:overflow-hidden">
      {/* Left Side: Real-world construction site visual with editorial headline */}
      <div className="w-full h-full min-h-[380px] lg:min-h-0 relative overflow-hidden">
        <ContractorHero className="h-full w-full" />
      </div>

      {/* Right Side: Contractor Agreement Voice Creation & Review Workspace */}
      <div className="w-full h-full min-h-0 bg-[#F8F4E9] overflow-y-auto flex flex-col">
        <ContractorAgreementCreation
          key={agreementData?.session_id || 'create'}
          onBack={() => navigateToStep(3)} // Back navigates back to Contractor Dashboard
          onShareWithWorker={(data, navigateToNext = true) => {
            setAgreementData(data)
            try {
              sessionStorage.setItem(STORAGE_KEYS.ACTIVE_AGREEMENT, JSON.stringify(data))
            } catch {
              // ignore
            }
            if (navigateToNext) {
              navigateToStep(5, true) // Replace Step 6 with Step 5 so Step 6 is not in the history stack!
            }
          }}
          initialAgreement={agreementData}
        />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <LanguageProvider>
      <MainContent />
    </LanguageProvider>
  )
}
