import { ArrowRight } from 'lucide-react'
import { SelectionCard } from '../common/SelectionCard'
import { LanguageSwitcher } from '../common/LanguageSwitcher'
import { useLanguage } from '../../context/useLanguage'

export function LanguageStep({ onContinue }) {
  const { activeLanguage, setActiveLanguage, supportedLanguages, t } = useLanguage()

  const handleSelectLanguage = (code) => {
    setActiveLanguage(code)
  }

  const handleContinue = (e) => {
    e.preventDefault()
    if (onContinue) {
      onContinue()
    }
  }

  return (
    <div className="flex flex-col justify-between min-h-full p-6 sm:p-10 lg:p-14 xl:p-16 max-w-xl mx-auto w-full">
      {/* Top Bar with Language Switcher */}
      <div className="flex items-center justify-between pb-6 sm:pb-8 shrink-0">
        <div className="lg:hidden">
          {/* Logo only visible on small screens where hero might be stacked or minimized */}
          <span className="text-sm font-semibold tracking-tight text-[#E75D2E]">
            KaamClear
          </span>
        </div>
        <div className="ml-auto">
          <LanguageSwitcher />
        </div>
      </div>

      {/* Main Form Content */}
      <div className="my-auto py-4">
        {/* Step Indicator with Progress Line */}
        <div className="mb-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#8A8177]">
            {t('step1.stepIndicator')}
          </div>
          {/* 2-Segment Progress Bar: Step 1 is active (orange), Step 2 is pending (light beige) */}
          <div className="mt-2.5 flex items-center gap-1.5 w-32">
            <div className="h-1 flex-1 rounded-full bg-[#E75D2E] transition-all duration-300" />
            <div className="h-1 flex-1 rounded-full bg-[#E7DFD4]" />
          </div>
        </div>

        {/* Heading & Subtitle */}
        <h2 className="font-editorial text-3xl sm:text-4xl lg:text-[2.6rem] font-normal leading-[1.15] text-[#1E1916] tracking-tight">
          {t('step1.heading')}
        </h2>
        <p className="mt-2.5 text-sm sm:text-base text-[#756D65] leading-relaxed">
          {t('step1.description')}
        </p>

        {/* Language Selection Cards List */}
        <div className="mt-8 space-y-3.5" role="radiogroup" aria-label="Preferred language">
          {supportedLanguages.map((lang) => {
            const isSelected = activeLanguage === lang.code
            const langData = t(`step1.languages.${lang.code}`)
            const title = typeof langData === 'object' && langData.title ? langData.title : lang.nativeName
            const subtitle = typeof langData === 'object' && langData.subtitle ? langData.subtitle : (lang.nativeName !== lang.name ? lang.name : '')

            return (
              <SelectionCard
                key={lang.code}
                selected={isSelected}
                onClick={() => handleSelectLanguage(lang.code)}
                avatarContent={lang.symbol}
                title={title}
                subtitle={subtitle}
              />
            )
          })}
        </div>

        {/* Primary Continue Button */}
        <div className="mt-8 sm:mt-10">
          <button
            type="button"
            onClick={handleContinue}
            className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl sm:rounded-2xl bg-[#E75D2E] hover:bg-[#D25023] active:bg-[#BC441A] text-white font-medium sm:font-semibold text-base sm:text-lg shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer focus:outline-hidden focus:ring-3 focus:ring-[#E75D2E]/40 group"
          >
            <span>{t('common.continue')}</span>
            <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </div>

      {/* Bottom spacer / subtle caption */}
      <div className="pt-6 text-center lg:text-left shrink-0">
        <p className="text-xs text-[#9E958C]">
          Language preference will be saved on this device.
        </p>
      </div>
    </div>
  )
}
