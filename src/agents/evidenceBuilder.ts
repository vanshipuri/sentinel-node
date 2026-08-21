// ─── Agent #3: EvidenceBuilderAgent ──────────────────────────────────────────────
// Merges flags from pattern + behavioral agents into a deterministic, audit-ready
// explanation bundle (FlagMergerTool + SummaryComposerTool).

import { AgentResult, TransactionInput } from './types'

const AGENT_VERSION = 'evidence-builder-v1.1.0'

const FLAG_DESCRIPTIONS: Record<string, string> = {
  AMOUNT_SPIKE: 'High amount vs global pattern',
  AMOUNT_DEVIATION: 'High amount vs customer history',
  GEO_MISMATCH: 'Abnormal location (impossible travel)',
  GEO_DEVIATION: 'Abnormal location distance',
  RAPID_LOCATION_CHANGE: 'Rapid geographic shift',
  NEW_DEVICE: 'Unrecognized device fingerprint',
  NEW_IP_RANGE: 'IP outside customer\'s known ranges',
  RARE_MERCHANT: 'Unusual merchant category for customer',
  BURST_ACTIVITY: 'Transaction velocity burst',
  NEW_ACCOUNT: 'Recently opened account',
  UNUSUAL_TIME: 'Outside typical transaction hours',
  HIGH_RISK_COUNTRY: 'Elevated-risk destination country',
  IP_COUNTRY_MISMATCH: 'IP geolocation conflicts with declared country',
  RISKY_CATEGORY_CNP: 'High-risk category over card-not-present',
  ODD_HOUR: 'Night-time transaction window',
}

export function runEvidenceBuilder(
  tx: TransactionInput,
  pattern: AgentResult,
  behavioral: AgentResult
): AgentResult {
  const startedAt = new Date().toISOString()

  // FlagMergerTool — dedupe, keep stable order (pattern first, then behavioral)
  const merged: string[] = []
  for (const f of [...pattern.flags, ...behavioral.flags]) {
    if (!merged.includes(f)) merged.push(f)
  }

  // SummaryComposerTool — human-readable evidence bundle
  const lines = merged.map((f) => FLAG_DESCRIPTIONS[f] ?? f)
  const summary =
    merged.length === 0
      ? 'No adverse evidence. Both pattern and behavioral agents returned clean results.'
      : `${lines.join('. ')}. ${merged.length} combined flag${merged.length > 1 ? 's' : ''} across pattern and behavioral agents.`

  return {
    agentName: 'Evidence Builder',
    agentVersion: AGENT_VERSION,
    score: Math.round((pattern.score + behavioral.score) / 2),
    flags: merged,
    contributions: [
      ...pattern.contributions.map((c) => ({ ...c, signal: `pattern:${c.signal}` })),
      ...behavioral.contributions.map((c) => ({ ...c, signal: `behavioral:${c.signal}` })),
    ],
    reasoning: summary,
    startedAt,
    finishedAt: new Date().toISOString(),
  }
}
