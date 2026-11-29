/**
 * API configuration for KaamClear frontend.
 * Automatically resolves the correct backend host (localhost or local LAN IP for mobile testing).
 */
export function getApiBaseUrl() {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/+$/, '')
  }

  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname
    // If testing on LAN IP (e.g. 192.168.x.x or 10.x.x.x), point to backend on the same host:8000
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:8000`
    }
  }

  return 'http://127.0.0.1:8000'
}

export const API_BASE_URL = getApiBaseUrl()
