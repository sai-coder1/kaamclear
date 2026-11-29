import { useState } from 'react'
import { LanguageProvider } from './context/LanguageContext'
import { EditorialHero } from './components/onboarding/EditorialHero'
import { LanguageStep } from './components/onboarding/LanguageStep'
import { RoleStep } from './components/onboarding/RoleStep'
import { ContractorHero } from './components/contractor/ContractorHero'
import { ContractorAgreementCreation } from './components/contractor/ContractorAgreementCreation'
import { WorkerInterface } from './components/worker/WorkerInterface'
import { AgreementSessionPreview } from './components/session/AgreementSessionPreview'

function MainContent() {
  const [currentStep, setCurrentStep] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    // If a shared session link is opened, route directly to the Worker Interface
    if (params.get('session') || params.get('sessionId')) return 4
    const step = parseInt(params.get('step'), 10)
    if (step >= 1 && step <= 5) return step
    if (params.get('role') === 'worker') return 4
    return 1
  }) // 1 = Language, 2 = Role, 3 = Contractor Create, 4 = Worker Interface, 5 = Active Session

  // State to pass extracted & corrected agreement terms to worker interface & shared session
  const [agreementData, setAgreementData] = useState({
    dailyWage: 700,
    workingHours: 8,
    overtime: 100,
    overtimeUnit: 'unconfirmed', // Default to unconfirmed overtime to ensure clarification workflow is testable
    paymentSchedule: 'Every Saturday',
    scopeOfWork: 'Masonry & Plastering',
  })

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
                if (role === 'contractor') {
                  setCurrentStep(3)
                } else {
                  setCurrentStep(4)
                }
              }}
            />
          )}
        </div>
      </div>
    )
  }

  // Step 3: Contractor Agreement Creation screen (Voice-first + Editable review)
  if (currentStep === 3) {
    return (
      <div className="min-h-screen w-full bg-[#FAF8F5] flex flex-col lg:grid lg:grid-cols-[48%_52%] xl:grid-cols-[46%_54%] lg:h-screen lg:max-h-screen lg:overflow-hidden">
        {/* Left Side: Real-world construction site visual with editorial headline */}
        <div className="w-full h-full min-h-[380px] lg:min-h-0 relative overflow-hidden">
          <ContractorHero className="h-full w-full" />
        </div>

        {/* Right Side: Contractor Agreement Voice Creation & Review Workspace */}
        <div className="w-full h-full min-h-0 bg-[#F8F4E9] overflow-y-auto flex flex-col">
          <ContractorAgreementCreation
            onBack={() => setCurrentStep(2)}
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
  return (
    <AgreementSessionPreview
      onRestartOnboarding={() => setCurrentStep(1)}
      agreement={agreementData}
    />
  )
}

export default function App() {
  return (
    <LanguageProvider>
      <MainContent />
    </LanguageProvider>
  )
}
