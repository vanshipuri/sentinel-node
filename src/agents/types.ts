// ─── Agent Pipeline Types ────────────────────────────────────────────────────────
// Mirrors the Java sentinel-ai-agent output contracts, implemented natively in TS.

export interface CustomerProfile {
  home_country?: string
  home_city?: string
  avg_transaction_amount?: number
  std_transaction_amount?: number
  known_devices?: string[]
  known_ip_prefixes?: string[]
  last_login_location?: string
  last_login_time?: string
  account_age_days?: number
  typical_merchant_categories?: string[]
  typical_txn_hours?: [number, number] // [startHour, endHour] UTC
  txns_last_hour?: number
  baseline_txns_per_hour?: number
}

export interface TransactionInput {
  transaction_id: string
  customer_id: string
  customer_name?: string
  amount: number
  currency?: string
  merchant?: string
  merchant_category?: string
  channel?: string
  country?: string
  city?: string
  device_id?: string
  ip_address?: string
  timestamp?: string
  customer_profile?: CustomerProfile
}

export interface SignalContribution {
  signal: string
  points: number
  detail: string
}

export interface AgentResult {
  agentName: string
  agentVersion: string
  score: number // 0-100
  flags: string[]
  contributions: SignalContribution[]
  reasoning: string
  startedAt: string
  finishedAt: string
}

export interface AggregationResult extends AgentResult {
  finalScore: number
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  decision: 'ALLOW' | 'REVIEW' | 'STEP_UP_AUTH' | 'BLOCK'
  recommendedAction: string
  boostApplied: number
  blendWeights: { pattern: number; behavioral: number }
}

export interface ExecutedAction {
  tool: string
  status: 'EXECUTED' | 'SKIPPED'
  detail: string
  timestamp: string
}

export interface PipelineRun {
  correlationId: string
  policyVersion: string
  orchestratorVersion: string
  transaction: TransactionInput
  pattern: AgentResult
  behavioral: AgentResult
  evidence: AgentResult
  aggregate: AggregationResult
  actions: ExecutedAction[]
  timings: { agent: string; ms: number }[]
}

export const POLICY_VERSION = 'action-policy-2026-08-21'
export const ORCHESTRATOR_VERSION = 'orchestrator-node-v1.0.0'
