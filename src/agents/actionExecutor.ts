// ─── Agent #5: ActionExecutor ────────────────────────────────────────────────────
// Policy-governed: only explicitly registered tools may run; the executor cannot
// improvise actions. Tool registry mirrors the Java action tools.

import { AggregationResult, ExecutedAction, POLICY_VERSION, TransactionInput } from './types'

type ActionTool = (tx: TransactionInput, agg: AggregationResult) => ExecutedAction

const now = () => new Date().toISOString()

// Registered tools (FreezeTransactionTool, NotifySecurityTeamTool, etc.)
const TOOL_REGISTRY: Record<string, ActionTool> = {
  freeze_transaction: (tx) => ({
    tool: 'freeze_transaction', status: 'EXECUTED',
    detail: `Transaction ${tx.transaction_id} frozen pending manual review (policy ${POLICY_VERSION})`,
    timestamp: now(),
  }),
  notify_security_team: (tx, agg) => ({
    tool: 'notify_security_team', status: 'EXECUTED',
    detail: `Security team notified via SOC — ${agg.severity}: ${severityMessage(agg)}`,
    timestamp: now(),
  }),
  request_step_up_auth: (tx) => ({
    tool: 'request_step_up_auth', status: 'EXECUTED',
    detail: `Step-up authentication (OTP + biometric) requested for customer ${tx.customer_id}`,
    timestamp: now(),
  }),
  create_case_report: (tx, agg) => ({
    tool: 'create_case_report', status: 'EXECUTED',
    detail: `Audit-ready case report generated (score=${agg.finalScore}, severity=${agg.severity})`,
    timestamp: now(),
  }),
  escalate_to_human: (tx) => ({
    tool: 'escalate_to_human', status: 'EXECUTED',
    detail: `Case escalated to human fraud analyst queue for ${tx.transaction_id}`,
    timestamp: now(),
  }),
}

// Action policy: decision → ordered tool list. The executor may ONLY run these.
const ACTION_POLICY: Record<AggregationResult['decision'], string[]> = {
  BLOCK: ['freeze_transaction', 'notify_security_team', 'create_case_report'],
  STEP_UP_AUTH: ['request_step_up_auth', 'notify_security_team', 'create_case_report'],
  REVIEW: ['notify_security_team', 'create_case_report'],
  ALLOW: ['create_case_report'],
}

export function runActionExecutor(tx: TransactionInput, agg: AggregationResult): ExecutedAction[] {
  const toolNames = ACTION_POLICY[agg.decision] ?? ['create_case_report']
  return toolNames.map((name) => {
    const tool = TOOL_REGISTRY[name]
    if (!tool) {
      return { tool: name, status: 'SKIPPED' as const, detail: 'Tool not in registry — policy violation prevented', timestamp: now() }
    }
    return tool(tx, agg)
  })
}

function severityMessage(agg: AggregationResult): string {
  switch (agg.severity) {
    case 'CRITICAL': return 'Critical risk detected, transaction blocked.'
    case 'HIGH': return 'High risk detected, step-up auth requested.'
    case 'MEDIUM': return 'Medium risk detected, queued for review.'
    default: return 'Low risk, report filed.'
  }
}
