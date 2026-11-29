import { useState, useEffect, useCallback } from 'react'
import { translations, SUPPORTED_LANGUAGES } from '../localization/translations'
import { LanguageContext } from './LanguageContextDefinition'

const STORAGE_KEYS = {
  ACTIVE_LANG: 'kaamclear_active_lang',
  CONTRACTOR_LANG: 'kaamclear_contractor_lang',
  WORKER_LANG: 'kaamclear_worker_lang',
  USER_ROLE: 'kaamclear_user_role',
}

export function LanguageProvider({ children }) {
  // Step 1 selected language (defaults to 'te' as seen in the reference mock, or saved, or ?lang=)
  const [activeLanguage, setActiveLanguageState] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      const urlLang = params.get('lang')
      if (urlLang && translations[urlLang]) return urlLang
    } catch {
      // ignore
    }
    const saved = localStorage.getItem(STORAGE_KEYS.ACTIVE_LANG)
    return saved && translations[saved] ? saved : 'te'
  })

  // Role selected in Step 2 ('contractor' | 'worker' | null)
  const [userRole, setUserRoleState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.USER_ROLE)
    return saved || null
  })

  // Independent language preferences for the two participants
  const [participantLanguages, setParticipantLanguages] = useState(() => {
    const savedContractor = localStorage.getItem(STORAGE_KEYS.CONTRACTOR_LANG)
    const savedWorker = localStorage.getItem(STORAGE_KEYS.WORKER_LANG)
    return {
      contractor: savedContractor && translations[savedContractor] ? savedContractor : 'te',
      worker: savedWorker && translations[savedWorker] ? savedWorker : 'hi',
    }
  })

  // Keep document lang attribute synced for accessibility & typography
  useEffect(() => {
    document.documentElement.lang = activeLanguage
  }, [activeLanguage])

  // Set the active UI language and persist
  const setActiveLanguage = useCallback((langCode) => {
    if (!translations[langCode]) return
    setActiveLanguageState(langCode)
    localStorage.setItem(STORAGE_KEYS.ACTIVE_LANG, langCode)

    // Also sync to current role's independent preference if set
    if (userRole === 'contractor') {
      setParticipantLanguages((prev) => {
        const next = { ...prev, contractor: langCode }
        localStorage.setItem(STORAGE_KEYS.CONTRACTOR_LANG, langCode)
        return next
      })
    } else if (userRole === 'worker') {
      setParticipantLanguages((prev) => {
        const next = { ...prev, worker: langCode }
        localStorage.setItem(STORAGE_KEYS.WORKER_LANG, langCode)
        return next
      })
    }
  }, [userRole])

  // Select user role and link language
  const setUserRole = useCallback((role) => {
    setUserRoleState(role)
    if (role) {
      localStorage.setItem(STORAGE_KEYS.USER_ROLE, role)
      // Save current active language to this participant's preference
      setParticipantLanguages((prev) => {
        const next = { ...prev, [role]: activeLanguage }
        const key = role === 'contractor' ? STORAGE_KEYS.CONTRACTOR_LANG : STORAGE_KEYS.WORKER_LANG
        localStorage.setItem(key, activeLanguage)
        return next
      })
    } else {
      localStorage.removeItem(STORAGE_KEYS.USER_ROLE)
    }
  }, [activeLanguage])

  // Independent language update for Contractor or Worker
  const setParticipantLanguage = useCallback((role, langCode) => {
    if (!translations[langCode] || !['contractor', 'worker'].includes(role)) return
    setParticipantLanguages((prev) => {
      const next = { ...prev, [role]: langCode }
      const key = role === 'contractor' ? STORAGE_KEYS.CONTRACTOR_LANG : STORAGE_KEYS.WORKER_LANG
      localStorage.setItem(key, langCode)
      return next
    })

    // If currently viewing as this role, also update activeLanguage
    if (userRole === role) {
      setActiveLanguageState(langCode)
      localStorage.setItem(STORAGE_KEYS.ACTIVE_LANG, langCode)
    }
  }, [userRole])

  // Translation function: supports dotted paths 'step1.heading', param replacement '{name}', fallback to 'en'
  const t = useCallback((path, params = {}, langOverride = null) => {
    const lang = langOverride || activeLanguage
    const keys = path.split('.')

    const resolve = (langCode) => {
      let current = translations[langCode]
      for (const key of keys) {
        if (current === undefined || current === null) return undefined
        current = current[key]
      }
      return current
    }

    let value = resolve(lang)
    if (value === undefined) {
      // Fallback to English
      value = resolve('en')
    }

    if (typeof value !== 'string') {
      return value ?? path
    }

    // Replace {params}
    return Object.entries(params).reduce((str, [k, v]) => {
      return str.replace(new RegExp(`\\{${k}\\}`, 'g'), v)
    }, value)
  }, [activeLanguage])

  const currentLanguageMeta = SUPPORTED_LANGUAGES.find((l) => l.code === activeLanguage) || SUPPORTED_LANGUAGES[0]

  return (
    <LanguageContext.Provider
      value={{
        activeLanguage,
        setActiveLanguage,
        userRole,
        setUserRole,
        participantLanguages,
        setParticipantLanguage,
        currentLanguageMeta,
        supportedLanguages: SUPPORTED_LANGUAGES,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  )
}
