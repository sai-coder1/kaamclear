import { useState } from 'react'
import { ArrowRight, ArrowLeft, HardHat, User } from 'lucide-react'
import { SelectionCard } from '../common/SelectionCard'
import { LanguageSwitcher } from '../common/LanguageSwitcher'
import { useLanguage } from '../../context/useLanguage'

export function RoleStep({ onBack, onContinue }) {
  const { userRole, setUserRole, t } = useLanguage()
  // Default to userRole or 'contractor' (as shown in the reference image)
  const [selectedRole, setSelectedRole] = useState(userRole || 'contractor')

  const handleSelectRole = (role) => {
    setSelectedRole(role)
  }

  const handleContinue = (e) => {
    e.preventDefault()
    setUserRole(selectedRole)
    if (onContinue) {
      onContinue(selectedRole)
    }
  }

  const contractorInfo = t('step2.roles.contractor')
  const workerInfo = t('step2.roles.worker')

  return (
    <div className="flex flex-col justify-between min-h-full p-6 sm:p-10 lg:p-14 xl:p-16 max-w-xl mx-auto w-full">
      {/* Top Bar with Back Navigation and Language Switcher */}
      <div className="flex items-center justify-between pb-6 sm:pb-8 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs sm:text-sm font-medium text-[#6B635B] hover:text-[#1F1A17] hover:bg-[#F2ECE3] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('common.back')}</span>
        </button>

        <LanguageSwitcher />
      </div>

      {/* Main Form Content */}
      <div className="my-auto py-4">
        {/* Step Indicator with Progress Line (Full 2/2 progress) */}
        <div className="mb-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#8A8177]">
            {t('step2.stepIndicator')}
          </div>
          {/* 2-Segment Progress Bar: Both Step 1 and Step 2 are completed (orange) */}
          <div className="mt-2.5 flex items-center gap-1.5 w-32">
            <div className="h-1 flex-1 rounded-full bg-[#E75D2E] transition-all duration-300" />
            <div className="h-1 flex-1 rounded-full bg-[#E75D2E] transition-all duration-300" />
          </div>
        </div>

        {/* Heading & Subtitle */}
        <h2 className="font-editorial text-3xl sm:text-4xl lg:text-[2.6rem] font-normal leading-[1.15] text-[#1E1916] tracking-tight">
          {t('step2.heading')}
        </h2>
        <p className="mt-2.5 text-sm sm:text-base text-[#756D65] leading-relaxed">
          {t('step2.description')}
        </p>

        {/* Role Selection Cards */}
        <div className="mt-8 space-y-3.5" role="radiogroup" aria-label="Participant role">
          {/* Contractor Option */}
          <SelectionCard
            selected={selectedRole === 'contractor'}
            onClick={() => handleSelectRole('contractor')}
            avatarContent={<HardHat className="w-6 h-6 stroke-[1.8]" />}
            title={contractorInfo.title || 'Contractor'}
            subtitle={contractorInfo.subtitle || 'Create a work agreement.'}
          />

          {/* Worker Option */}
          <SelectionCard
            selected={selectedRole === 'worker'}
            onClick={() => handleSelectRole('worker')}
            avatarContent={<User className="w-6 h-6 stroke-[1.8]" />}
            title={workerInfo.title || 'Worker'}
            subtitle={workerInfo.subtitle || 'Join an agreement.'}
          />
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

      {/* Bottom info */}
      <div className="pt-6 text-center lg:text-left shrink-0">
        <p className="text-xs text-[#9E958C]">
          Roles can collaborate with independent languages seamlessly.
        </p>
      </div>
    </div>
  )
}
