import { Sparkles, Mic } from 'lucide-react'
import { KaamClearLogo } from '../common/KaamClearLogo'
import { useLanguage } from '../../context/useLanguage'
import contractorHeroImg from '../../assets/contractor-hero.jpg'

export function ContractorHero({ className = '' }) {
  const { t } = useLanguage()

  return (
    <aside
      className={`relative flex flex-col justify-between overflow-hidden bg-[#161311] text-white p-7 sm:p-10 lg:p-14 xl:p-16 min-h-[380px] lg:min-h-0 h-full w-full ${className}`}
    >
      {/* Background photographic visual from real-world construction context */}
      <div className="absolute inset-0 z-0">
        <img
          src={contractorHeroImg}
          alt="Contractor on construction site reviewing digital work terms"
          className="w-full h-full object-cover object-[center_35%] filter brightness-[0.82] contrast-[1.08]"
        />
        {/* Editorial atmospheric gradient overlays */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/45 to-black/85" />
        <div className="absolute inset-0 bg-radial-[at_top_left] from-black/60 via-transparent to-black/70" />
      </div>

      {/* Top Branding */}
      <div className="relative z-10 shrink-0">
        <KaamClearLogo variant="light" size="default" />
      </div>

      {/* Middle Editorial Headline */}
      <div className="relative z-10 my-auto py-8 lg:py-12 max-w-xl">
        <h1 className="font-editorial text-3xl sm:text-4xl lg:text-[2.85rem] xl:text-[3.25rem] font-normal leading-[1.12] tracking-tight text-[#FBF8F3]">
          {t('contractorCreate.heroHeadlinePart1')}
          <span className="block mt-1 sm:mt-2">
            {t('contractorCreate.heroHeadlinePart2')}
          </span>
          <span className="block mt-1 sm:mt-2 text-[#E75D2E] font-medium">
            {t('contractorCreate.heroHeadlineHighlight')}
          </span>
        </h1>

        <p className="mt-5 sm:mt-7 text-sm sm:text-base lg:text-lg text-[#E6DFD6]/90 font-normal leading-relaxed max-w-md">
          {t('contractorCreate.heroSubtitle')}
        </p>
      </div>

      {/* Bottom Value Proposition Pill Badge */}
      <div className="relative z-10 pt-4 shrink-0">
        <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-black/50 backdrop-blur-md border border-white/15 text-xs sm:text-sm text-[#F0EBE3] shadow-lg">
          <div className="flex items-center gap-1.5 pr-2 border-r border-white/20 text-[#F7C4B2]">
            <Mic className="w-4 h-4" />
            <Sparkles className="w-3.5 h-3.5 text-[#E75D2E]" />
          </div>
          <span className="font-medium tracking-wide">
            {t('contractorCreate.voiceTagline')}
          </span>
        </div>
      </div>
    </aside>
  )
}
