import { useState } from 'react'
import {
  Mic,
  Volume2,
  HardHat,
  User,
  ArrowRightLeft,
  CheckCircle2,
  RotateCcw,
  Languages,
  Calendar,
  IndianRupee,
  Briefcase,
  ShieldCheck,
} from 'lucide-react'
import { KaamClearLogo } from '../common/KaamClearLogo'
import { LanguageSwitcher } from '../common/LanguageSwitcher'
import { useLanguage } from '../../context/useLanguage'

export function AgreementSessionPreview({ onRestartOnboarding, agreement }) {
  const {
    userRole,
    setUserRole,
    participantLanguages,
    setParticipantLanguage,
    supportedLanguages,
    t,
  } = useLanguage()

  // Track which view perspective is currently highlighted
  const [currentPerspective, setCurrentPerspective] = useState(userRole || 'contractor')

  const contractorLang = participantLanguages.contractor
  const workerLang = participantLanguages.worker

  const contractorLangMeta = supportedLanguages.find((l) => l.code === contractorLang) || supportedLanguages[0]
  const workerLangMeta = supportedLanguages.find((l) => l.code === workerLang) || supportedLanguages[1]

  const togglePerspective = () => {
    const nextRole = currentPerspective === 'contractor' ? 'worker' : 'contractor'
    setCurrentPerspective(nextRole)
    setUserRole(nextRole)
  }

  // Active agreement terms (fallback to defaults if not provided)
  const activeWage = agreement?.dailyWage ? `₹${agreement.dailyWage} / day` : t('session.dailyWageValue')
  const activeHours = agreement?.workingHours ? `${agreement.workingHours} hrs/day` : '8 hrs/day'
  const activeOvertime = agreement?.overtime
    ? agreement.overtimeUnit === 'fixed'
      ? `₹${agreement.overtime} (Fixed total)`
      : agreement.overtimeUnit === 'undecided' || agreement.overtimeUnit === 'unconfirmed'
      ? 'Not yet decided (Unresolved)'
      : `₹${agreement.overtime} / hr`
    : 'Not yet decided (Unresolved)'
  const activePayment = agreement?.paymentSchedule || t('session.payoutFrequencyValue')
  const activeScope = agreement?.scopeOfWork || t('session.workTypeValue')

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#26211E] flex flex-col">
      {/* Top Navigation Bar with post-onboarding Language Switcher */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-[#EBE3D7] px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <KaamClearLogo variant="dark" size="small" />
          <div className="hidden sm:flex items-center gap-2 pl-4 border-l border-[#E2DAD0]">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#F5EDE3] text-[#7A6A5C]">
              {userRole === 'contractor' ? t('common.contractor') : t('common.worker')}
            </span>
            <span className="text-xs text-[#8A8177]">
              {t('session.activeAgreement')}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Post-onboarding accessible Language Switcher */}
          <div className="flex items-center gap-2">
            <span className="hidden md:inline text-xs text-[#7B726A] font-medium">
              {t('common.language')}:
            </span>
            <LanguageSwitcher />
          </div>

          <button
            type="button"
            onClick={onRestartOnboarding}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#DED5CA] bg-white hover:bg-[#F8F4EE] text-xs font-medium text-[#5E554D] transition-colors cursor-pointer"
            title="Return to Onboarding steps"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('session.restartFlow')}</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Content */}
      <main className="flex-1 max-w-6xl mx-auto w-full p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8">
        {/* Architecture Notice Banner */}
        <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E9E1D6] shadow-xs">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#FDF0EB] text-[#E75D2E] flex items-center justify-center shrink-0 mt-0.5">
                <Languages className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-semibold text-[#1F1A17]">
                    {t('session.title')}
                  </h2>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E5F5EC] text-[#227B4E] flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {t('session.statusPendingConsent')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#736B63] mt-1 max-w-2xl leading-relaxed">
                  {t('session.independentLanguagesNotice')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={togglePerspective}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F7F2EC] hover:bg-[#EFE8DF] text-xs sm:text-sm font-medium text-[#403831] border border-[#E2DAD0] transition-colors shrink-0 cursor-pointer"
            >
              <ArrowRightLeft className="w-4 h-4 text-[#E75D2E]" />
              <span>{t('session.switchActiveView')}</span>
            </button>
          </div>
        </section>

        {/* Independent Dual Participant Language Panel Showcase */}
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
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#7B7269]">
                    {contractorLangMeta.nativeName} ({contractorLangMeta.name})
                  </p>
                </div>
              </div>

              {/* Independent Contractor Language Switcher */}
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

            {/* Voice Input & Translation Demo */}
            <div className="mt-5 space-y-4">
              <div className="bg-[#FAF7F2] rounded-2xl p-4 border border-[#ECE4DA]">
                <div className="flex items-center justify-between text-xs font-semibold text-[#8C8176] mb-2">
                  <span className="flex items-center gap-1.5 text-[#E75D2E]">
                    <Mic className="w-3.5 h-3.5" />
                    {t('session.contractorSpeaks', { lang: contractorLangMeta.nativeName })}
                  </span>
                  <span className="text-[11px] bg-white px-2 py-0.5 rounded-full border border-[#E6DDD2]">
                    Audio Input
                  </span>
                </div>
                <p className="text-sm font-medium text-[#221C18] italic">
                  {t('session.sampleContractorVoice', {}, contractorLang)}
                </p>
              </div>

              <div className="bg-[#F8F5EE] rounded-2xl p-4 border border-[#EBE3D7]">
                <div className="flex items-center justify-between text-xs font-semibold text-[#8C8176] mb-2">
                  <span className="flex items-center gap-1.5 text-[#4D6B53]">
                    <Volume2 className="w-3.5 h-3.5" />
                    {t('session.sampleWorkerTranslated', { lang: contractorLangMeta.nativeName })}
                  </span>
                  <span className="text-[11px] bg-white px-2 py-0.5 rounded-full border border-[#E6DDD2]">
                    Synthesized
                  </span>
                </div>
                <p className="text-sm text-[#423C36]">
                  {t('session.sampleWorkerVoice', {}, contractorLang)}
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
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#7B7269]">
                    {workerLangMeta.nativeName} ({workerLangMeta.name})
                  </p>
                </div>
              </div>

              {/* Independent Worker Language Switcher */}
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

            {/* Voice Input & Translation Demo for Worker */}
            <div className="mt-5 space-y-4">
              <div className="bg-[#FAF7F2] rounded-2xl p-4 border border-[#ECE4DA]">
                <div className="flex items-center justify-between text-xs font-semibold text-[#8C8176] mb-2">
                  <span className="flex items-center gap-1.5 text-[#4D6B53]">
                    <Volume2 className="w-3.5 h-3.5" />
                    {t('session.sampleContractorTranslated', { lang: workerLangMeta.nativeName })}
                  </span>
                  <span className="text-[11px] bg-white px-2 py-0.5 rounded-full border border-[#E6DDD2]">
                    Synthesized
                  </span>
                </div>
                <p className="text-sm text-[#423C36]">
                  {t('session.sampleContractorVoice', {}, workerLang)}
                </p>
              </div>

              <div className="bg-[#FAF7F2] rounded-2xl p-4 border border-[#ECE4DA]">
                <div className="flex items-center justify-between text-xs font-semibold text-[#8C8176] mb-2">
                  <span className="flex items-center gap-1.5 text-[#E75D2E]">
                    <Mic className="w-3.5 h-3.5" />
                    {t('session.workerSpeaks', { lang: workerLangMeta.nativeName })}
                  </span>
                  <span className="text-[11px] bg-white px-2 py-0.5 rounded-full border border-[#E6DDD2]">
                    Audio Input
                  </span>
                </div>
                <p className="text-sm font-medium text-[#221C18] italic">
                  {t('session.sampleWorkerVoice', {}, workerLang)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Structured Agreement Terms Card */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#EAE2D8] shadow-xs">
          <div className="flex items-center justify-between pb-6 border-b border-[#F0EBE3]">
            <div>
              <h3 className="font-editorial text-2xl sm:text-3xl text-[#1E1916]">
                {t('session.agreementTerms')}
              </h3>
              <p className="text-xs sm:text-sm text-[#787068] mt-1">
                Extracted transparently via voice consensus
              </p>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF5EE] text-[#E75D2E] text-xs font-semibold border border-[#E8DFD3]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Voice Agreed</span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#ECE5DC]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7E756C] mb-1.5">
                <Briefcase className="w-4 h-4 text-[#E75D2E]" />
                <span>{t('session.workType')}</span>
              </div>
              <p className="font-medium text-sm sm:text-base text-[#1E1916]">
                {activeScope}
              </p>
            </div>

            <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#ECE5DC]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7E756C] mb-1.5">
                <IndianRupee className="w-4 h-4 text-[#E75D2E]" />
                <span>{t('session.dailyWage')}</span>
              </div>
              <p className="font-medium text-sm sm:text-base text-[#1E1916]">
                {activeWage}
              </p>
              <span className="text-[11px] text-[#8C8379] block mt-0.5">
                Overtime: {activeOvertime}
              </span>
            </div>

            <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#ECE5DC]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7E756C] mb-1.5">
                <Calendar className="w-4 h-4 text-[#E75D2E]" />
                <span>Shift Duration</span>
              </div>
              <p className="font-medium text-sm sm:text-base text-[#1E1916]">
                {activeHours}
              </p>
            </div>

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
    </div>
  )
}
