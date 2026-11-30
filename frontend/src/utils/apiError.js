/**
 * Formats API errors (including FastAPI 422 structured validation errors)
 * into human-readable strings, preventing '[object Object]' in the UI.
 *
 * @param {object|string|null} errJson Parsed JSON response body from failed fetch
 * @param {number|string} [fallbackStatus] HTTP status code for fallback message
 * @returns {string} Human-readable error description
 */
export function formatApiErrorMessage(errJson, fallbackStatus) {
  if (!errJson) {
    return fallbackStatus ? `Request failed with status ${fallbackStatus}.` : 'An unexpected error occurred.'
  }

  // 1. Direct string detail (e.g. HTTPException(status_code=404, detail="Session not found"))
  if (typeof errJson.detail === 'string' && errJson.detail.trim()) {
    return errJson.detail
  }

  // 2. FastAPI structured validation errors (Array of { loc, msg, type, input, ... })
  if (Array.isArray(errJson.detail) && errJson.detail.length > 0) {
    const formattedErrors = errJson.detail
      .map((item) => {
        if (!item) return null
        if (typeof item === 'string') return item
        if (typeof item === 'object') {
          // Format field location e.g. ["body", "responseType"] -> "responseType"
          const field = Array.isArray(item.loc)
            ? item.loc.filter((part) => part !== 'body').join('.')
            : ''
          const msg = item.msg || item.message || JSON.stringify(item)
          return field ? `${field}: ${msg}` : msg
        }
        return String(item)
      })
      .filter(Boolean)

    if (formattedErrors.length > 0) {
      return formattedErrors.join('; ')
    }
  }

  // 3. Nested detail object (e.g. { detail: { message: "..." } })
  if (errJson.detail && typeof errJson.detail === 'object') {
    if (typeof errJson.detail.message === 'string') return errJson.detail.message
    if (typeof errJson.detail.msg === 'string') return errJson.detail.msg
  }

  // 4. Top-level message or error fields
  if (typeof errJson.message === 'string' && errJson.message.trim()) {
    return errJson.message
  }
  if (typeof errJson.error === 'string' && errJson.error.trim()) {
    return errJson.error
  }

  return fallbackStatus ? `Request failed with status ${fallbackStatus}.` : 'An unexpected error occurred.'
}
