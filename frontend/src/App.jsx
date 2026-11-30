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
  const [agreementData, setAgreementData] = useState({
    dailyWage: 700,
    workingHours: 8,
    overtime: 100,
    overtimeUnit: 'unconfirmed', // Default to unconfirmed overtime to ensure clarification workflow is testable
    paymentSchedule: 'Every Saturday',
    scopeOfWork: 'Masonry & Plastering',
  })

  // Keep worker session ID stored in localStorage when navigating as worker
  useEffect(() => {
    if (agreementData?.sessionId || agreementData?.session_id) {
      const sid = agreementData.sessionId || agreementData.session_id
      try {
        localStorage.setItem(STORAGE_KEYS.WORKER_SESSION_ID, sid)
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
            <LanguageStep onContinue={() => setCurrentStep(2)} />
          ) : (
            <RoleStep
              onBack={() => setCurrentStep(1)}
              onContinue={(role) => {
                try {
                  localStorage.setItem(STORAGE_KEYS.USER_ROLE, role)
                } catch {
                  // ignore
                }
                if (role === 'contractor') {
                  setCurrentStep(3) // Route contractor directly to Contractor Dashboard (Requirement 1)
                } else {
                  setCurrentStep(4) // Route worker directly to Worker Interface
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
          setCurrentStep(6)
        }}
        onReopenAgreement={(session) => {
          // Reopen existing agreement with its actual saved data from SQLite (Requirement 1 & 3)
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
          setCurrentStep(6)
        }}
        onBack={() => setCurrentStep(2)}
      />
    )
  }

  // Step 4: Dedicated Mobile-first Worker Interface (Review, Listen, Clarify, Respond)
  if (currentStep === 4) {
    return (
      <WorkerInterface
        agreement={agreementData}
        onBack={() => setCurrentStep(2)}
        onProceedToSession={() => setCurrentStep(5)}
      />
    )
  }

  // Step 5: Active Shared Agreement Session demonstrating dual-language architecture
  if (currentStep === 5) {
    return (
      <AgreementSessionPreview
        onRestartOnboarding={() => setCurrentStep(1)}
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
          onBack={() => setCurrentStep(3)} // Back navigates back to Contractor Dashboard
          onShareWithWorker={(data, navigateToNext = true) => {
            setAgreementData(data)
            if (navigateToNext) {
              setCurrentStep(4)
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
