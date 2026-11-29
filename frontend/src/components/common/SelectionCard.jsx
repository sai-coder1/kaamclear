import { Check } from 'lucide-react'

export function SelectionCard({
  selected = false,
  onClick,
  avatarContent,
  title,
  subtitle,
  badge = null,
  disabled = false,
  className = '',
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      role="radio"
      aria-checked={selected}
      className={`w-full text-left transition-all duration-200 rounded-2xl p-4 sm:p-5 flex items-center justify-between border cursor-pointer select-none group focus:outline-hidden focus:ring-2 focus:ring-[#E75D2E]/40 ${
        selected
          ? 'bg-white border-[#E75D2E] shadow-sm ring-1 ring-[#E75D2E]/25'
          : 'bg-white/90 hover:bg-white border-[#EDE5DA] hover:border-[#D6CBC0] shadow-2xs'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
    >
      <div className="flex items-center gap-4 min-w-0 pr-3">
        {/* Avatar circle */}
        <div
          className={`shrink-0 w-12 h-12 rounded-full flex items-center justify-center font-medium transition-colors ${
            selected
              ? 'bg-[#FBECE4] text-[#E75D2E]'
              : 'bg-[#F3E7DB] text-[#4A423B] group-hover:bg-[#EFE3D5]'
          }`}
        >
          {typeof avatarContent === 'string' ? (
            <span className="text-xl font-semibold tracking-wide">
              {avatarContent}
            </span>
          ) : (
            avatarContent
          )}
        </div>

        {/* Text information */}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-base sm:text-lg font-semibold text-[#1F1A17] tracking-tight truncate">
              {title}
            </span>
            {badge && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F5EFE6] text-[#7C736A] tracking-wider uppercase">
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[#7A7168] mt-0.5 leading-snug line-clamp-1">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Radio / Checkmark status circle */}
      <div className="shrink-0 pl-2">
        {selected ? (
          <div className="w-6 h-6 rounded-full bg-[#E75D2E] text-white flex items-center justify-center shadow-xs transition-transform transform scale-100">
            <Check className="w-3.5 h-3.5 stroke-[2.8]" />
          </div>
        ) : (
          <div className="w-6 h-6 rounded-full border-2 border-[#D9D1C6] group-hover:border-[#BDB3A7] transition-colors" />
        )}
      </div>
    </button>
  )
}
