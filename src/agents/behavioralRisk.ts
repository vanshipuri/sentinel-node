// ─── Agent #2: BehavioralRiskDetector ────────────────────────────────────────────
// Scores deviation from the *customer's own* historical behavior. 8 deterministic
// signal tools: amount σ, geo deviation, new device, new IP range, merchant
// novelty, time deviation, burst activity, new account.

import { AgentResult, SignalContribution, TransactionInput } from './types'
import { haversineKm, ipCountryGuess, locate, parseLocation } from './geo'

const AGENT_VERSION = 'behavioral-risk-v1.3.0'

export function runBehavioralRisk(tx: TransactionInput): AgentResult {
  const startedAt = new Date().toISOString()
  const p = tx.customer_profile ?? {}
  const flags: string[] = []
  const contributions: SignalContribution[] = []

  // Signal 1: AmountDeviationSignal (z-score vs personal history)
  if (p.avg_transaction_amount != null) {
    const std = p.std_transaction_amount ?? Math.max(1, p.avg_transaction_amount * 0.35)
    const sigma = (tx.amount - p.avg_transaction_amount) / std
    if (sigma >= 3) {
      flags.push('AMOUNT_DEVIATION')
      contributions.push({
        signal: 'amount_deviation', points: Math.min(25, 8 + sigma * 0.18),
        detail: `Amount ${sigma.toFixed(1)}σ above customer's normal ($${p.avg_transaction_amount.toLocaleString()} avg)`,
      })
    }
  }

  // Signal 2: GeoDeviationSignal
  if (p.last_login_location) {
    const from = parseLocation(p.last_login_location)
    const a = locate(from.city, from.country)
    const b = locate(tx.city, tx.country)
    if (a && b) {
      const km = haversineKm(a, b)
      if (km > 1000) {
        flags.push('GEO_DEVIATION')
        const minutes = p.last_login_time && tx.timestamp
          ? Math.max(1, Math.round((new Date(tx.timestamp).getTime() - new Date(p.last_login_time).getTime()) / 60000))
          : null
        contributions.push({
          signal: 'geo_deviation', points: Math.min(20, 6 + km / 800),
          detail: `Travel ${Math.round(km).toLocaleString()} km from last known location (${from.city ?? from.country})${minutes ? ` in ${minutes} minutes${km / (minutes / 60) > 900 ? ' — impossible' : ''}` : ''}`,
        })
      }
    } else if (
      from.country && tx.country && from.country.toUpperCase() !== tx.country.toUpperCase()
    ) {
      flags.push('GEO_DEVIATION')
      contributions.push({
        signal: 'geo_deviation', points: 12,
        detail: `Country changed from ${from.country.toUpperCase()} to ${tx.country.toUpperCase()} since last login`,
      })
    }
  }

  // Signal 3: NewDeviceSignal
  if (tx.device_id && p.known_devices && !p.known_devices.includes(tx.device_id)) {
    flags.push('NEW_DEVICE')
    contributions.push({
      signal: 'new_device', points: 15,
      detail: `New device fingerprint ${tx.device_id} not in known_devices [${p.known_devices.join(', ')}]`,
    })
  }

  // Signal 4: NewIpRangeSignal
  if (tx.ip_address) {
    const ipCountry = ipCountryGuess(tx.ip_address)
    const homeCountry = p.home_country?.toUpperCase()
    const knownPrefix = p.known_ip_prefixes?.some((pre) => tx.ip_address!.startsWith(pre))
    if (!knownPrefix && ipCountry && homeCountry && ipCountry !== homeCountry) {
      flags.push('NEW_IP_RANGE')
      contributions.push({
        signal: 'new_ip_range', points: 12,
        detail: `IP ${tx.ip_address} is a ${ipCountry} range, not ${homeCountry} range`,
      })
    }
  }

  // Signal 5: MerchantNoveltySignal
  if (
    tx.merchant_category && p.typical_merchant_categories &&
    !p.typical_merchant_categories.map((c) => c.toUpperCase()).includes(tx.merchant_category.toUpperCase())
  ) {
    flags.push('RARE_MERCHANT')
    contributions.push({
      signal: 'merchant_novelty', points: 8,
      detail: `Merchant category ${tx.merchant_category.toUpperCase()} unusual for this customer (typical: ${p.typical_merchant_categories.join(', ')})`,
    })
  }

  // Signal 6: TimeDeviationSignal
  if (tx.timestamp && p.typical_txn_hours) {
    const h = new Date(tx.timestamp).getUTCHours()
    const [lo, hi] = p.typical_txn_hours
    const inWindow = lo <= hi ? h >= lo && h <= hi : h >= lo || h <= hi
    if (!inWindow) {
      flags.push('UNUSUAL_TIME')
      contributions.push({
        signal: 'time_deviation', points: 6,
        detail: `Transaction at ${String(h).padStart(2, '0')}:xx UTC outside customer's typical window ${lo}:00–${hi}:00`,
      })
    }
  }

  // Signal 7: BurstActivitySignal
  if (p.txns_last_hour != null) {
    const baseline = p.baseline_txns_per_hour ?? 0.2
    const ratio = p.txns_last_hour / Math.max(0.05, baseline)
    if (ratio >= 10 && p.txns_last_hour >= 3) {
      flags.push('BURST_ACTIVITY')
      contributions.push({
        signal: 'burst_activity', points: Math.min(15, 6 + ratio / 10),
        detail: `Burst: ${p.txns_last_hour} txns/hr vs baseline ${baseline} (${Math.round(ratio)}× normal)`,
      })
    }
  }

  // Signal 8: NewAccountSignal
  if (p.account_age_days != null && p.account_age_days <= 14) {
    flags.push('NEW_ACCOUNT')
    contributions.push({
      signal: 'new_account', points: 10,
      detail: `New account (${p.account_age_days} days old) — elevated money-mule risk`,
    })
  }

  const raw = contributions.reduce((s, c) => s + c.points, 0)
  const score = Math.min(100, Math.round(raw * 1.15)) // BehavioralScoreBlender calibration

  return {
    agentName: 'Behavioral Risk Agent',
    agentVersion: AGENT_VERSION,
    score,
    flags,
    contributions,
    reasoning:
      contributions.length === 0
        ? 'Transaction consistent with customer\'s historical behavior. No behavioral deviations detected.'
        : contributions.map((c) => c.detail).join('. ') + `. Behavioral score: ${score}/100.`,
    startedAt,
    finishedAt: new Date().toISOString(),
  }
}
