// ─── SentinelOrchestrator (Node) ─────────────────────────────────────────────────
// Coordinates agents #1–5 in sequence, emits correlation-ID-linked audit entries,
// and materializes an Alert + CaseDetail into the in-memory DB.

import { Alert, CaseDetail, AuditEntry, ActionEntry, AgentOutput } from '@/types/alert'
import { db } from '@/lib/mockDb'
import {
  ORCHESTRATOR_VERSION,
  PipelineRun,
  POLICY_VERSION,
  TransactionInput,
} from './types'
import { runPatternAnalyzer } from './patternAnalyzer'
import { runBehavioralRisk } from './behavioralRisk'
import { runEvidenceBuilder } from './evidenceBuilder'
import { runAggregatedScorer } from './aggregatedScorer'
import { runActionExecutor } from './actionExecutor'

let caseCounter = 9300

export function runPipeline(tx: TransactionInput): PipelineRun {
  const corrBase = `${tx.transaction_id}-${stamp()}`
  const timings: { agent: string; ms: number }[] = []

  const t1 = Date.now()
  const pattern = runPatternAnalyzer(tx)
  timings.push({ agent: 'TransactionPatternAnalyzer', ms: Date.now() - t1 })

  const t2 = Date.now()
  const behavioral = runBehavioralRisk(tx)
  timings.push({ agent: 'BehavioralRiskDetector', ms: Date.now() - t2 })

  const t3 = Date.now()
  const evidence = runEvidenceBuilder(tx, pattern, behavioral)
  timings.push({ agent: 'EvidenceBuilderAgent', ms: Date.now() - t3 })

  const t4 = Date.now()
  const aggregate = runAggregatedScorer(pattern, behavioral, evidence)
  timings.push({ agent: 'AggregatedRiskScorer', ms: Date.now() - t4 })

  const t5 = Date.now()
  const actions = runActionExecutor(tx, aggregate)
  timings.push({ agent: 'ActionExecutor', ms: Date.now() - t5 })

  return {
    correlationId: corrBase,
    policyVersion: POLICY_VERSION,
    orchestratorVersion: ORCHESTRATOR_VERSION,
    transaction: tx,
    pattern,
    behavioral,
    evidence,
    aggregate,
    actions,
    timings,
  }
}

/** Run the pipeline AND persist a new Alert + CaseDetail. Returns the CaseDetail. */
export function ingestTransaction(tx: TransactionInput): CaseDetail {
  const run = runPipeline(tx)
  const { aggregate } = run

  caseCounter += 1
  const caseId = `F-${caseCounter}`
  const alertId = `ALERT-${String(db.alerts.length + 1).padStart(3, '0')}`
  const nowIso = new Date().toISOString()

  const alert: Alert = {
    id: alertId,
    transactionId: tx.transaction_id,
    customerId: tx.customer_id,
    customerName: tx.customer_name ?? tx.customer_id,
    finalRiskScore: aggregate.finalScore,
    severity: aggregate.severity,
    status: aggregate.severity === 'LOW' ? 'RESOLVED' : aggregate.severity === 'MEDIUM' ? 'QUEUED' : 'REVIEWING',
    recommendedAction: aggregate.recommendedAction,
    timestamp: nowIso,
    caseId,
  }

  const agentOutputs: AgentOutput[] = [
    toOutput(run.pattern),
    toOutput(run.behavioral),
    toOutput(run.evidence),
    toOutput(run.aggregate),
  ]

  const actionsExecuted: ActionEntry[] = run.actions.map((a, i) => ({
    id: `ACT-${caseId}-${i + 1}`,
    type: a.tool as ActionEntry['type'],
    performedBy: ORCHESTRATOR_VERSION,
    timestamp: a.timestamp,
    note: a.detail,
  }))

  const auditTrail: AuditEntry[] = [
    audit(run, 1, `TransactionPatternAnalyzer — COMPLETE (score=${run.pattern.score}, flags=[${run.pattern.flags.join(', ')}])`),
    audit(run, 2, `BehavioralRiskDetector — COMPLETE (score=${run.behavioral.score}, flags=[${run.behavioral.flags.join(', ')}])`),
    audit(run, 3, `EvidenceBuilderAgent — COMPLETE (${run.evidence.flags.length} merged flags)`),
    audit(run, 4, `AggregatedRiskScorer — COMPLETE (score=${aggregate.finalScore}, ${aggregate.severity}, ${aggregate.decision})`),
    audit(run, 5, `ActionExecutor — COMPLETE (${run.actions.map((a) => a.tool).join(', ')})`),
  ]

  const caseDetail: CaseDetail = {
    caseId,
    alert,
    status: aggregate.severity === 'CRITICAL' || aggregate.severity === 'HIGH' ? 'IN_REVIEW' : 'OPEN',
    assignedTo: aggregate.severity === 'CRITICAL' ? 'Marcus Vance' : null,
    agentOutputs,
    actionsExecuted,
    auditTrail,
    relatedTransactionIds: [tx.transaction_id],
    notes: [],
    policyVersion: POLICY_VERSION,
    agentVersion: ORCHESTRATOR_VERSION,
  }

  // Persist to in-memory DB (newest first)
  db.alerts.unshift(alert)
  db.cases.unshift(caseDetail)
  refreshAnalytics()

  return caseDetail
}

function toOutput(r: { agentName: string; reasoning: string; flags: string[]; finishedAt: string }): AgentOutput {
  return { agentName: r.agentName, summary: r.reasoning, flags: r.flags, timestamp: r.finishedAt }
}

function audit(run: PipelineRun, step: number, event: string): AuditEntry {
  return {
    id: `AUD-${run.correlationId}-${step}`,
    event,
    actor: 'sentinel-orchestrator',
    timestamp: new Date().toISOString(),
    correlationId: `${run.correlationId}-${String(step).padStart(3, '0')}`,
    policyVersion: run.policyVersion,
  }
}

function refreshAnalytics() {
  const sev: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 }
  const flagCounts: Record<string, number> = {}
  for (const a of db.alerts) sev[a.severity] = (sev[a.severity] ?? 0) + 1
  for (const c of db.cases)
    for (const o of c.agentOutputs)
      for (const f of o.flags) flagCounts[f] = (flagCounts[f] ?? 0) + 1

  db.analytics.alertsBySeverity = (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((s) => ({
    severity: s,
    count: sev[s],
  }))
  db.analytics.topFlags = Object.entries(flagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([flag, count]) => ({ flag, count }))
  db.analytics.escalationRatePct = Math.round(
    (100 * db.cases.filter((c) => c.status === 'ESCALATED').length) / Math.max(1, db.cases.length)
  )
}

function stamp(): string {
  const d = new Date()
  const p = (n: number, l = 2) => String(n).padStart(l, '0')
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`
}
