export function KaamClearLogo({ variant = 'light', size = 'default', className = '' }) {
  const isLight = variant === 'light'
  const textColor = isLight ? 'text-white' : 'text-[#1F1A17]'
  const subColor = isLight ? 'text-white/80' : 'text-[#5C544E]'

  const iconSizes = {
    small: 'w-7 h-7',
    default: 'w-9 h-9',
    large: 'w-11 h-11',
  }

  const textSizes = {
    small: 'text-lg',
    default: 'text-2xl',
    large: 'text-3xl',
  }

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      {/* Warm orange handshake / agreement emblem */}
      <div className={`relative flex items-center justify-center ${iconSizes[size] || iconSizes.default}`}>
        <svg
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full drop-shadow-sm"
        >
          {/* Handshake heart silhouette */}
          <path
            d="M20 7.5C18.2 5.5 15.3 4.5 12.5 5C8.3 5.7 5 9.2 5 13.5C5 17.5 7.8 21.2 11.2 24.5C13.8 27.1 16.9 29.8 19.5 32.2C19.8 32.5 20.2 32.5 20.5 32.2C23.1 29.8 26.2 27.1 28.8 24.5C32.2 21.2 35 17.5 35 13.5C35 9.2 31.7 5.7 27.5 5C24.7 4.5 21.8 5.5 20 7.5Z"
            fill="#E75D2E"
          />
          {/* Stylized clasp lines representing hands interlocking */}
          <path
            d="M13 16L18 21L27 12"
            stroke="white"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.95"
          />
          <path
            d="M16 23L22 17"
            stroke="#F7C4B2"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.8"
          />
          <path
            d="M20 26L25 21"
            stroke="#F7C4B2"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.8"
          />
        </svg>
      </div>

      <div className="flex items-baseline">
        <span className={`font-semibold tracking-tight ${textColor} ${textSizes[size] || textSizes.default}`}>
          Kaam
        </span>
        <span className={`font-normal tracking-tight ${subColor} ${textSizes[size] || textSizes.default}`}>
          Clear
        </span>
      </div>
    </div>
  )
}
