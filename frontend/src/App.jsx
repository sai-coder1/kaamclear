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
}

function MainContent() {
  const [currentStep, setCurrentStep] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      const sharedSession = params.get('session') || params.get('sessionId')

      // If a shared session link is opened, route directly to the Worker Interface
      if (sharedSession) {
        localStorage.setItem(STORAGE_KEYS.USER_ROLE, 'worker')
        localStorage.setItem(STORAGE_KEYS.WORKER_SESSION_ID, sharedSession)
        return 4
      }

      // If history state records an active step (e.g. page reload on Step 5)
      if (typeof window.history.state?.step === 'number' && window.history.state.step >= 1 && window.history.state.step <= 6) {
        return window.history.state.step
      }

      const explicitStep = parseInt(params.get('step'), 10)
      if (explicitStep >= 1 && explicitStep <= 6) return explicitStep

      const roleParam = params.get('role')
      if (roleParam === 'contractor') return 3
      if (roleParam === 'worker') return 4

      // Persistent role restored from localStorage (Requirement 4)
      const savedRole = localStorage.getItem(STORAGE_KEYS.USER_ROLE)
      if (savedRole === 'contractor') {
        // Return to Contractor Dashboard on reload/reopen
        return 3
      }
      if (savedRole === 'worker') {
        const savedWorkerSession = localStorage.getItem(STORAGE_KEYS.WORKER_SESSION_ID)
        if (savedWorkerSession) return 4
      }

      return 1
    } catch {
      return 1
    }
  }) // 1 = Language, 2 = Role, 3 = Contractor Dashboard, 4 = Worker Interface, 5 = Active Session, 6 = Contractor Agreement Create/Edit

  // State to pass extracted & corrected agreement terms to worker interface & shared session
  const [agreementData, setAgreementData] = useState(() => {
    try {
      const saved = sessionStorage.getItem('kaamclear_active_agreement')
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

  // Synchronized step navigation with browser history support (Requirement 7)
  const navigateToStep = (newStep, replace = false) => {
    setCurrentStep((prevStep) => {
      if (prevStep === newStep) return prevStep
      try {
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

  // Handle browser back and forward button navigation (Requirement 7)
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
      } else {
        // Sensible fallback when no state is recorded on back navigation
        const savedRole = localStorage.getItem(STORAGE_KEYS.USER_ROLE)
        if (savedRole === 'contractor') {
          // If contractor is on active session (5) or create screen (6), return to dashboard (3)
          setCurrentStep((curr) => (curr === 5 || curr === 6 ? 3 : curr))
        } else if (savedRole === 'worker') {
          setCurrentStep((curr) => (curr === 5 ? 4 : curr))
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
        sessionStorage.setItem('kaamclear_active_agreement', JSON.stringify(agreementData))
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
          setAgreementData({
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
          })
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
            if (navigateToNext) {
              navigateToStep(5) // Navigate to Active Work Agreement view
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
