import { Users } from 'lucide-react'
import { KaamClearLogo } from '../common/KaamClearLogo'
import { useLanguage } from '../../context/useLanguage'
import heroBgImg from '../../assets/hero-bg.jpg'

export function EditorialHero({ className = '' }) {
  const { t } = useLanguage()

  return (
    <aside
      className={`relative flex flex-col justify-between overflow-hidden bg-[#161311] text-white p-7 sm:p-10 lg:p-14 xl:p-16 min-h-[380px] lg:min-h-0 h-full w-full ${className}`}
    >
      {/* Background photographic visual with editorial mood overlay */}
      <div className="absolute inset-0 z-0">
        <img
          src={heroBgImg}
          alt="Contractor and worker discussing a digital work agreement on a construction site"
          className="w-full h-full object-cover object-[center_30%] sm:object-[center_25%] lg:object-[center_35%] filter brightness-[0.88] contrast-[1.05]"
        />
        {/* Editorial atmospheric gradient overlays */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/35 to-black/85" />
        <div className="absolute inset-0 bg-radial-[at_top_left] from-black/50 via-transparent to-black/60" />
      </div>

      {/* Top Branding */}
      <div className="relative z-10 shrink-0">
        <KaamClearLogo variant="light" size="default" />
      </div>

      {/* Middle Editorial Headline */}
      <div className="relative z-10 my-auto py-8 lg:py-12 max-w-xl">
        <h1 className="font-editorial text-4xl sm:text-5xl lg:text-[3.25rem] xl:text-[3.75rem] font-normal leading-[1.08] tracking-tight text-[#FBF8F3]">
          {t('brand.headlinePart1')}
          <span className="block mt-1 sm:mt-2">
            {t('brand.headlinePart2')}
          </span>
          <span className="block mt-1 sm:mt-2 text-[#E75D2E] font-medium italic sm:not-italic">
            {t('brand.headlineHighlight')}
          </span>
        </h1>

        <p className="mt-5 sm:mt-7 text-sm sm:text-base lg:text-lg text-[#E6DFD6]/90 font-normal leading-relaxed max-w-md">
          {t('brand.description')}
        </p>
      </div>

      {/* Bottom Value Proposition Pill Badge */}
      <div className="relative z-10 pt-4 shrink-0">
        <div className="inline-flex items-center gap-3.5 px-4 py-2.5 rounded-xl bg-black/45 backdrop-blur-md border border-white/15 text-xs sm:text-sm text-[#F0EBE3] shadow-lg">
          <div className="flex items-center gap-2 pr-1 border-r border-white/20">
            <Users className="w-4 h-4 text-[#F7C4B2]" />
          </div>
          <span className="font-medium tracking-wide">
            {t('brand.tagline')}
          </span>
        </div>
      </div>
    </aside>
  )
}
