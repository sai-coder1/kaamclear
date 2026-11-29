import { parseAgreementSpeech } from './speechParser.js'

export const testCases = [
  // 1. Telugu sentence with explicit hourly rate
  {
    category: 'Telugu explicit hourly rate',
    text: 'సో రోజుకు ₹700. 8 గంటలు పని. అదనంగా పని చేస్తే గంటకు ₹100. శనివారం జీతం.',
    expected: {
      dailyWage: 700,
      workingHours: 8,
      overtime: 100,
      overtimeUnit: 'hourly',
      paymentSchedule: 'Every Saturday',
    },
  },
  {
    category: 'Telugu explicit hourly rate 2',
    text: 'ఓవర్‌టైమ్ గంటకు 100 రూపాయలు ఇస్తాను',
    expected: {
      overtime: 100,
      overtimeUnit: 'hourly',
    },
  },

  // 2. Hindi sentence with explicit hourly rate
  {
    category: 'Hindi explicit hourly rate',
    text: 'दैनिक मजदूरी 700 रुपये, 8 घंटे काम, ओवरटाइम 100 रुपये प्रति घंटा मिलेगा, हर शनिवार को भुगतान',
    expected: {
      dailyWage: 700,
      workingHours: 8,
      overtime: 100,
      overtimeUnit: 'hourly',
      paymentSchedule: 'Every Saturday',
    },
  },
  {
    category: 'Hindi explicit hourly rate 2',
    text: 'प्रति घंटे 150 रुपये अतिरिक्त मिलेंगे',
    expected: {
      overtime: 150,
      overtimeUnit: 'hourly',
    },
  },

  // 3. English sentence with explicit hourly rate
  {
    category: 'English explicit hourly rate',
    text: 'Daily wage ₹700, 8 working hours, overtime ₹100 per hour, payment every Saturday',
    expected: {
      dailyWage: 700,
      workingHours: 8,
      overtime: 100,
      overtimeUnit: 'hourly',
      paymentSchedule: 'Every Saturday',
    },
  },
  {
    category: 'English explicit hourly rate (/hr)',
    text: 'Daily wage ₹800, 8 hours, overtime 120/hr, weekly payment',
    expected: {
      dailyWage: 800,
      workingHours: 8,
      overtime: 120,
      overtimeUnit: 'hourly',
      paymentSchedule: 'Weekly',
    },
  },

  // 4. Overtime amount without a unit (Ambiguous)
  {
    category: 'Telugu overtime without unit (sample audio)',
    text: 'సో రోజుకు ₹700 ఇస్తాను. ఆ రోజు 8 గంటలు పని చేయండి. అదనంగా పని చేస్తే దానికి ₹100 ఇస్తాను. ప్రతి శనివారం జీతం ఇస్తాను.',
    expected: {
      dailyWage: 700,
      workingHours: 8,
      overtime: 100,
      overtimeUnit: 'unconfirmed',
      paymentSchedule: 'Every Saturday',
    },
  },
  {
    category: 'Hindi overtime without unit',
    text: 'दैनिक मजदूरी 700 रुपये, 8 घंटे काम, अतिरिक्त काम के लिए 100 रुपये दूँगी, हर शनिवार को भुगतान',
    expected: {
      dailyWage: 700,
      workingHours: 8,
      overtime: 100,
      overtimeUnit: 'unconfirmed',
      paymentSchedule: 'Every Saturday',
    },
  },
  {
    category: 'English overtime without unit',
    text: 'Daily wage ₹700, 8 working hours, overtime ₹100, payment every Saturday',
    expected: {
      dailyWage: 700,
      workingHours: 8,
      overtime: 100,
      overtimeUnit: 'unconfirmed',
      paymentSchedule: 'Every Saturday',
    },
  },

  // 5. Fixed overtime amount
  {
    category: 'Telugu fixed overtime amount',
    text: 'అదనంగా పని చేస్తే మొత్తం ₹150 ఇస్తాను',
    expected: {
      overtime: 150,
      overtimeUnit: 'fixed',
    },
  },
  {
    category: 'Telugu fixed overtime amount 2',
    text: 'ఓవర్‌టైమ్ ఫిక్స్డ్ ₹200 ఇస్తాను',
    expected: {
      overtime: 200,
      overtimeUnit: 'fixed',
    },
  },
  {
    category: 'Hindi fixed overtime amount',
    text: 'ओवरटाइम एकमुश्त 200 रुपये होगा',
    expected: {
      overtime: 200,
      overtimeUnit: 'fixed',
    },
  },
  {
    category: 'English fixed overtime amount',
    text: 'Daily wage ₹700, 8 working hours, fixed ₹150 overtime, payment every Saturday',
    expected: {
      dailyWage: 700,
      workingHours: 8,
      overtime: 150,
      overtimeUnit: 'fixed',
      paymentSchedule: 'Every Saturday',
    },
  },

  // 6. Missing overtime amount
  {
    category: 'Missing overtime amount',
    text: 'Daily wage ₹700, 8 working hours, payment every Saturday',
    expected: {
      dailyWage: 700,
      workingHours: 8,
      overtime: undefined,
      overtimeUnit: undefined,
      paymentSchedule: 'Every Saturday',
    },
  },
]

export function runTests() {
  let passed = 0
  let failed = 0

  console.log('--- Running Speech Parser Overtime Ambiguity Tests ---')
  for (const t of testCases) {
    const result = parseAgreementSpeech(t.text)
    let isMatch = true
    for (const [key, val] of Object.entries(t.expected)) {
      if (result[key] !== val) {
        isMatch = false
        break
      }
    }

    if (isMatch) {
      console.log(`[PASS] ${t.category}:`, JSON.stringify(result))
      passed++
    } else {
      console.error(
        `[FAIL] ${t.category}\n  Input: "${t.text}"\n  Expected: ${JSON.stringify(t.expected)}\n  Actual:   ${JSON.stringify(result)}`
      )
      failed++
    }
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed out of ${testCases.length} tests.`)
  if (failed > 0) {
    throw new Error(`${failed} tests failed`)
  }
}

// Auto-run if executed directly via Node
if (typeof globalThis !== 'undefined' && globalThis.process && globalThis.process.argv && globalThis.process.argv[1]?.endsWith('speechParser.test.js')) {
  runTests()
}
