/**
 * Utility to extract structured agreement terms from spoken or typed text
 * Supports English, Telugu, and Hindi keywords
 */
export function parseAgreementSpeech(text) {
  const result = {}
  if (!text || typeof text !== 'string') return result

  // Clean and normalize text
  const cleaned = text.trim()

  // 1. Find overtime clause and amount
  // Overtime indicator keywords across Telugu, Hindi, English
  const otMatch =
    cleaned.match(/(?:overtime|ఓవర్‌టైమ్|అదనంగా|అదనపు(?:\s+పని)?|ओवरटाइम|अतिरिक्त(?:\s+काम)?|ot)[^\d]*?(\d{2,4})/i) ||
    cleaned.match(/(\d{2,4})[^\d]*?(?:overtime|ఓవర్‌టైమ్|అదనంగా|అదనపు|ओवरटाइम|अतिरिक्त|ot)/i)

  if (otMatch) {
    const amount = parseInt(otMatch[1], 10)
    result.overtime = amount

    // Extract context window around overtime match to prevent false positives from distant clauses
    const matchIndex = otMatch.index || 0
    const start = Math.max(0, matchIndex - 40)
    const end = Math.min(cleaned.length, matchIndex + otMatch[0].length + 40)
    const context = cleaned.slice(start, end)

    // Explicit hourly indicators:
    // English: per hour, /hr, /hour, an hour, each hour, every hour
    // Telugu: గంటకు, గంటకి, ప్రతి గంటకు, ఒక గంటకు
    // Hindi: प्रति घंटा, प्रति घंटे, हर घंटे
    const isHourly = /(?:per\s*hour|\/\s*hr|\/\s*hour|an\s*hour|each\s*hour|every\s*hour|గంటకు|గంటకి|ప్రతి\s*గంటకు|ఒక\s*గంటకు|प्रति\s*घंट[ाे]|हर\s*घंटे)/i.test(context)

    // Explicit fixed / lump sum indicators:
    // English: fixed, flat, lump sum, total, one-time
    // Telugu: ఫిక్స్డ్, ఫిక్స్‌డ్, మొత్తం, ఒకేసారి, ఫ్లాట్
    // Hindi: फिक्स्ड, एकमुश्त, कुल, फ्लैट
    const isFixed = /(?:fixed|flat|lump\s*sum|total|one-time|ఫిక్స్డ్|ఫిక్స్‌డ్|మొత్తం|ఒకేసారి|ఫ్లాట్|फिक्स्ड|एकमुश्त|कुल|फ्लैट)/i.test(context)

    if (isHourly && !isFixed) {
      result.overtimeUnit = 'hourly'
    } else if (isFixed && !isHourly) {
      result.overtimeUnit = 'fixed'
    } else {
      // Never assume hourly for unspecified overtime amounts - mark as unconfirmed
      result.overtimeUnit = 'unconfirmed'
    }
  }

  // 2. Find working hours (1-24 hours)
  const hoursMatch =
    cleaned.match(/(\b[1-9]|1[0-9]|2[0-4]\b)\s*(?:hours|hrs|working\s+hours|గంటలు|घंटे)/i) ||
    cleaned.match(/(?:working\s+hours|hours|hrs|గంటలు|घंटे)[^\d]*?(\b[1-9]|1[0-9]|2[0-4]\b)/i)
  if (hoursMatch) {
    result.workingHours = parseInt(hoursMatch[1], 10)
  }

  // 3. Find daily wage: 3 to 5 digits (e.g. 500 to 10000)
  const wageMatch =
    cleaned.match(/(?:wage|daily\s+wage|వేతనం|రోజువారీ\s+వేతనం|రోజుకు|మజదూరీ|दैनिक\s+मजदूरी|मजदूरी|प्रतिदिन|₹|rupees|రూపాయలు|रुपये)[^\d]*?(\d{3,5})/i) ||
    cleaned.match(/(\d{3,5})/)
  if (wageMatch) {
    result.dailyWage = parseInt(wageMatch[1], 10)
  }

  // 4. Find payment schedule
  if (/saturday|శనివారం|शनिवार/i.test(cleaned)) {
    result.paymentSchedule = 'Every Saturday'
  } else if (/weekly|వారం|సాప్తాహిక్|साप्ताहिक/i.test(cleaned)) {
    result.paymentSchedule = 'Weekly'
  } else if (/daily|రోజువారీ|दैनिक/i.test(cleaned)) {
    result.paymentSchedule = 'Daily'
  } else if (/monthly|నెలకు|మాసిక్|मासिक|महीने/i.test(cleaned)) {
    result.paymentSchedule = 'Monthly'
  }

  return result
}
