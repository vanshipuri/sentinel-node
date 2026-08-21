// ─── Agent #1: TransactionPatternAnalyzer ────────────────────────────────────────
// Detects *global* anomalies (not customer-specific): unusual amounts, high-risk
// geo corridors, impossible travel, velocity bursts. All deterministic tools.

import { AgentResult, SignalContribution, TransactionInput } from './types'
import { haversineKm, ipCountryGuess, locate, parseLocation } from './geo'

const AGENT_VERSION = 'pattern-analyzer-v1.2.0'
const GLOBAL_AVG_AMOUNT = 500
const GLOBAL_STD_AMOUNT = 1000
const HIGH_RISK_COUNTRIES = new Set(['NG', 'RU', 'UA', 'RO', 'PK'])
const HIGH_RISK_CATEGORIES = new Set(['ELECTRONICS', 'GIFT_CARDS', 'CRYPTO', 'WIRE_TRANSFER', 'GAMBLING'])

export function runPatternAnalyzer(tx: TransactionInput): AgentResult {
  const startedAt = new Date().toISOString()
  const flags: string[] = []
  const contributions: SignalContribution[] = []
  const notes: string[] = []

  // Tool 1: Amount z-score vs global distribution
  const z = (tx.amount - GLOBAL_AVG_AMOUNT) / GLOBAL_STD_AMOUNT
  if (z >= 2) {
    const pts = Math.min(35, 10 + z * 5.5)
    flags.push('AMOUNT_SPIKE')
    contributions.push({
      signal: 'unusual_amount', points: round1(pts),
      detail: `Amount z-score ${z.toFixed(2)} — ${fmt(tx.amount, tx.currency)} vs global avg ${fmt(GLOBAL_AVG_AMOUNT, tx.currency)}`,
    })
    notes.push(`unusual amount (+${round1(pts)} pts)`)
  }

  // Tool 2: Impossible travel (Haversine vs last login)
  const profile = tx.customer_profile
  if (profile?.last_login_location && profile.last_login_time && tx.timestamp) {
    const from = parseLocation(profile.last_login_location)
    const a = locate(from.city, from.country)
    const b = locate(tx.city, tx.country)
    if (a && b) {
      const km = haversineKm(a, b)
      const minutes = Math.max(
        0.5,
        (new Date(tx.timestamp).getTime() - new Date(profile.last_login_time).getTime()) / 60000
      )
      const kmh = (km / minutes) * 60
      if (km > 500 && kmh > 900) {
        flags.push('GEO_MISMATCH')
        const pts = 25
        contributions.push({
          signal: 'impossible_travel', points: pts,
          detail: `Geo distance ${km.toFixed(1)} km in ${Math.round(minutes)} min (${Math.round(kmh).toLocaleString()} km/h — physically impossible)`,
        })
        notes.push(`impossible travel (+${pts.toFixed(1)} pts)`)
      } else if (km > 2000) {
        flags.push('RAPID_LOCATION_CHANGE')
        contributions.push({
          signal: 'rapid_location_change', points: 12,
          detail: `Location shifted ${km.toFixed(0)} km from last login (${profile.last_login_location} → ${tx.city ?? tx.country})`,
        })
        notes.push('rapid location change (+12.0 pts)')
      }
    }
  }

  // Tool 3: High-risk corridor (country risk list)
  if (tx.country && HIGH_RISK_COUNTRIES.has(tx.country.toUpperCase())) {
    flags.push('HIGH_RISK_COUNTRY')
    contributions.push({
      signal: 'high_risk_country', points: 10,
      detail: `Destination country ${tx.country.toUpperCase()} is on the elevated-risk corridor list`,
    })
    notes.push('high-risk country (+10.0 pts)')
  }

  // Tool 4: IP / declared-country mismatch
  const ipCountry = ipCountryGuess(tx.ip_address)
  if (ipCountry && tx.country && ipCountry !== tx.country.toUpperCase()) {
    flags.push('IP_COUNTRY_MISMATCH')
    contributions.push({
      signal: 'ip_country_mismatch', points: 8,
      detail: `IP ${tx.ip_address} geolocates to ${ipCountry} but transaction declares ${tx.country.toUpperCase()}`,
    })
    notes.push('IP/country mismatch (+8.0 pts)')
  }

  // Tool 5: Risky merchant category × card-not-present
  if (
    tx.merchant_category && HIGH_RISK_CATEGORIES.has(tx.merchant_category.toUpperCase()) &&
    (tx.channel ?? '').toUpperCase() === 'CARD_NOT_PRESENT'
  ) {
    flags.push('RISKY_CATEGORY_CNP')
    contributions.push({
      signal: 'risky_category_cnp', points: 8,
      detail: `${tx.merchant_category.toUpperCase()} purchase over CARD_NOT_PRESENT channel — common fraud pattern`,
    })
    notes.push('risky category over CNP (+8.0 pts)')
  }

  // Tool 6: Odd-hour transaction (global night-time heuristic 00:00–05:00 local-ish UTC)
  if (tx.timestamp) {
    const h = new Date(tx.timestamp).getUTCHours()
    if (h >= 0 && h < 5) {
      flags.push('ODD_HOUR')
      contributions.push({
        signal: 'odd_hour', points: 5,
        detail: `Transaction at ${String(h).padStart(2, '0')}:xx UTC — night-time window`,
      })
      notes.push('odd-hour transaction (+5.0 pts)')
    }
  }

  const score = Math.min(100, Math.round(contributions.reduce((s, c) => s + c.points, 0)))

  return {
    agentName: 'Pattern Analyzer',
    agentVersion: AGENT_VERSION,
    score,
    flags,
    contributions,
    reasoning:
      contributions.length === 0
        ? `No global anomalies detected. Amount within normal global range (z=${z.toFixed(2)}). Total risk: ${score}/100.`
        : `Anomalies detected: ${notes.join(', ')}. ${contributions.map((c) => c.detail).join('. ')}. Total risk: ${score}/100.`,
    startedAt,
    finishedAt: new Date().toISOString(),
  }
}

function round1(n: number) { return Math.round(n * 10) / 10 }
function fmt(n: number, cur?: string) {
  return `${cur === 'INR' ? '₹' : '$'}${n.toLocaleString()}`
}
