import { useState, useRef, useEffect } from 'react'
import { Globe, ChevronDown, Check } from 'lucide-react'
import { useLanguage } from '../../context/useLanguage'

export function LanguageSwitcher({
  currentLanguage,
  onSelectLanguage,
  label = null,
  className = '',
}) {
  const { activeLanguage, setActiveLanguage, supportedLanguages } = useLanguage()
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef(null)

  const activeLangCode = currentLanguage || activeLanguage
  const activeMeta = supportedLanguages.find((l) => l.code === activeLangCode) || supportedLanguages[0]

  // Close dropdown on click outside or escape key
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const handleSelect = (code) => {
    if (onSelectLanguage) {
      onSelectLanguage(code)
    } else {
      setActiveLanguage(code)
    }
    setIsOpen(false)
  }

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      {label && (
        <span className="block text-xs font-medium text-[#736B63] mb-1">
          {label}
        </span>
      )}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#E3DCD3] bg-white/90 hover:bg-white text-xs sm:text-sm font-medium text-[#38312B] shadow-2xs hover:shadow-xs transition-all duration-150 focus:outline-hidden focus:ring-2 focus:ring-[#E75D2E]/40"
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <Globe className="w-4 h-4 text-[#7A7168]" />
        <span>{activeMeta.name}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#7A7168] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-52 origin-top-right rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-black/10 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="px-3 py-2 border-b border-[#F0EAE1]">
            <p className="text-[11px] font-semibold tracking-wider uppercase text-[#8A8177]">
              Interface Language
            </p>
          </div>
          <div className="py-1">
            {supportedLanguages.map((lang) => {
              const isSelected = lang.code === activeLangCode
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => handleSelect(lang.code)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-sm transition-colors ${
                    isSelected
                      ? 'bg-[#FDF4EE] text-[#E75D2E] font-semibold'
                      : 'text-[#2D2825] hover:bg-[#F8F5F0]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-medium ${
                        isSelected
                          ? 'bg-[#E75D2E] text-white'
                          : 'bg-[#EFEAE2] text-[#635B54]'
                      }`}
                    >
                      {lang.symbol}
                    </span>
                    <div>
                      <div className="leading-tight font-medium">
                        {lang.nativeName}
                      </div>
                      {lang.nativeName !== lang.name && (
                        <div className="text-[11px] text-[#8C8379] font-normal leading-tight">
                          {lang.name}
                        </div>
                      )}
                    </div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-[#E75D2E]" />}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
