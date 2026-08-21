// ─── Agent #4: AggregatedRiskScorer ──────────────────────────────────────────────
// WeightedScoreBlender + RiskBooster + ScoreCalibrator + SeverityClassifier.

import { AgentResult, AggregationResult } from './types'

const AGENT_VERSION = 'aggregated-scorer-v1.2.0'
const W_PATTERN = 0.5
const W_BEHAVIORAL = 0.5

export function runAggregatedScorer(
  pattern: AgentResult,
  behavioral: AgentResult,
  evidence: AgentResult
): AggregationResult {
  const startedAt = new Date().toISOString()

  // WeightedScoreBlender
  const pNorm = pattern.score / 100
  const bNorm = behavioral.score / 100
  const blended = pNorm * W_PATTERN + bNorm * W_BEHAVIORAL

  // RiskBooster — corroborating independent signals boost confidence
  let boost = 0
  const boostReasons: string[] = []
  const flags = new Set(evidence.flags)
  const hasAmount = flags.has('AMOUNT_SPIKE') || flags.has('AMOUNT_DEVIATION')
  const hasGeo = flags.has('GEO_MISMATCH') || flags.has('GEO_DEVIATION') || flags.has('RAPID_LOCATION_CHANGE')
  const hasDevice = flags.has('NEW_DEVICE')
  if (hasAmount && hasGeo && hasDevice) { boost += 0.10; boostReasons.push('Amount+Device+Geo triple corroboration') }
  const newSignals = ['NEW_DEVICE', 'NEW_IP_RANGE', 'NEW_ACCOUNT'].filter((f) => flags.has(f)).length
  if (newSignals >= 3) { boost += 0.05; boostReasons.push(`${newSignals}× new-entity signals`) }
  if (flags.size >= 7) { boost += 0.05; boostReasons.push(`${flags.size} independent flags`) }

  // ScoreCalibrator
  const calibrated = Math.min(1, blended + boost)
  const finalScore = Math.round(calibrated * 100)

  // SeverityClassifier + policy decision
  let severity: AggregationResult['severity']
  let decision: AggregationResult['decision']
  let recommendedAction: string
  if (finalScore >= 80) { severity = 'CRITICAL'; decision = 'BLOCK'; recommendedAction = 'freeze_transaction' }
  else if (finalScore >= 60) { severity = 'HIGH'; decision = 'STEP_UP_AUTH'; recommendedAction = 'request_step_up_auth' }
  else if (finalScore >= 40) { severity = 'MEDIUM'; decision = 'REVIEW'; recommendedAction = 'notify_security_team' }
  else { severity = 'LOW'; decision = 'ALLOW'; recommendedAction = 'create_case_report' }

  const patternContribution = Math.round(pNorm * W_PATTERN * 100)
  const behavioralContribution = Math.round(bNorm * W_BEHAVIORAL * 100)

  return {
    agentName: 'Aggregated Risk Scorer',
    agentVersion: AGENT_VERSION,
    score: finalScore,
    finalScore,
    severity,
    decision,
    recommendedAction,
    boostApplied: Math.round(boost * 100) / 100,
    blendWeights: { pattern: W_PATTERN, behavioral: W_BEHAVIORAL },
    flags: evidence.flags,
    contributions: [
      { signal: 'pattern_agent', points: patternContribution, detail: `Pattern score ${pattern.score} × weight ${W_PATTERN}` },
      { signal: 'behavioral_agent', points: behavioralContribution, detail: `Behavioral score ${behavioral.score} × weight ${W_BEHAVIORAL}` },
      ...(boost > 0 ? [{ signal: 'risk_boost', points: Math.round(boost * 100), detail: boostReasons.join('; ') }] : []),
    ],
    reasoning:
      `Blended score: pattern ${pNorm.toFixed(2)} × ${W_PATTERN} + behavioral ${bNorm.toFixed(2)} × ${W_BEHAVIORAL} = ${blended.toFixed(2)}.` +
      (boost > 0 ? ` Boost +${boost.toFixed(2)} applied (${boostReasons.join('; ')}).` : ' No boost applied.') +
      ` Calibrated: ${calibrated.toFixed(2)} → ${finalScore}. Severity: ${severity}. Action: ${decision}.` +
      ` Source contributions: pattern_agent=${patternContribution}, behavioral_agent=${behavioralContribution}.`,
    startedAt,
    finishedAt: new Date().toISOString(),
  }
}
