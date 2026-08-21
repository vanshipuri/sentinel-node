import { runPipeline } from '../orchestrator'
import { TransactionInput } from '../types'

const FRAUD_TX: TransactionInput = {
  transaction_id: 'TX-TEST-FRAUD',
  customer_id: 'CUST-X1',
  customer_name: 'Test Fraudster',
  amount: 4950,
  currency: 'USD',
  merchant: 'ElectroHub Lagos',
  merchant_category: 'ELECTRONICS',
  channel: 'CARD_NOT_PRESENT',
  country: 'NG',
  city: 'Lagos',
  device_id: 'DEV-UNKNOWN-1',
  ip_address: '197.211.62.10',
  timestamp: '2026-03-17T09:04:00Z',
  customer_profile: {
    home_country: 'US',
    home_city: 'New York',
    avg_transaction_amount: 145,
    known_devices: ['DEV-IPHONE-001'],
    last_login_location: 'New York, US',
    last_login_time: '2026-03-17T09:00:00Z',
    account_age_days: 5,
    txns_last_hour: 5,
    baseline_txns_per_hour: 0.1,
    typical_merchant_categories: ['GROCERIES'],
  },
}

const BENIGN_TX: TransactionInput = {
  transaction_id: 'TX-TEST-OK',
  customer_id: 'CUST-X2',
  customer_name: 'Test Regular',
  amount: 120,
  currency: 'USD',
  merchant: 'Whole Foods',
  merchant_category: 'GROCERIES',
  channel: 'CARD_PRESENT',
  country: 'US',
  city: 'New York',
  device_id: 'DEV-KNOWN-1',
  ip_address: '73.10.20.30',
  timestamp: '2026-08-21T15:30:00Z',
  customer_profile: {
    home_country: 'US',
    home_city: 'New York',
    avg_transaction_amount: 110,
    known_devices: ['DEV-KNOWN-1'],
    last_login_location: 'New York, US',
    last_login_time: '2026-08-21T14:00:00Z',
    account_age_days: 900,
    typical_merchant_categories: ['GROCERIES', 'RESTAURANTS'],
  },
}

describe('5-agent pipeline', () => {
  it('flags the impossible-travel fraud scenario as CRITICAL / BLOCK', () => {
    const run = runPipeline(FRAUD_TX)

    expect(run.pattern.flags).toContain('AMOUNT_SPIKE')
    expect(run.pattern.flags).toContain('GEO_MISMATCH')
    expect(run.behavioral.flags).toEqual(
      expect.arrayContaining(['NEW_DEVICE', 'NEW_IP_RANGE', 'BURST_ACTIVITY', 'NEW_ACCOUNT'])
    )
    // Evidence bundle merges both agents' flags, deduped
    expect(new Set(run.evidence.flags).size).toBe(run.evidence.flags.length)
    expect(run.aggregate.finalScore).toBeGreaterThanOrEqual(80)
    expect(run.aggregate.severity).toBe('CRITICAL')
    expect(run.aggregate.decision).toBe('BLOCK')
    // Policy-governed actions for BLOCK
    expect(run.actions.map((a) => a.tool)).toEqual([
      'freeze_transaction',
      'notify_security_team',
      'create_case_report',
    ])
  })

  it('lets a normal transaction through as LOW / ALLOW', () => {
    const run = runPipeline(BENIGN_TX)
    expect(run.aggregate.finalScore).toBeLessThan(40)
    expect(run.aggregate.decision).toBe('ALLOW')
    expect(run.actions.map((a) => a.tool)).toEqual(['create_case_report'])
  })

  it('is deterministic — same input, same score', () => {
    const a = runPipeline(FRAUD_TX)
    const b = runPipeline(FRAUD_TX)
    expect(a.aggregate.finalScore).toBe(b.aggregate.finalScore)
    expect(a.evidence.flags).toEqual(b.evidence.flags)
  })

  it('stamps every audit-relevant output with versions', () => {
    const run = runPipeline(FRAUD_TX)
    expect(run.policyVersion).toMatch(/^action-policy-/)
    expect(run.pattern.agentVersion).toBeTruthy()
    expect(run.behavioral.agentVersion).toBeTruthy()
    expect(run.correlationId).toContain(FRAUD_TX.transaction_id)
  })
})
