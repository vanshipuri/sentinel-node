import { NextRequest, NextResponse } from 'next/server'
import { isApiConnected, proxyPostRaw } from '@/lib/apiProxy'
import { ingestTransaction } from '@/agents/orchestrator'
import { TransactionInput } from '@/agents/types'

// POST /api/ingest
// Runs the native Node 5-agent pipeline (Pattern → Behavioral → Evidence →
// Aggregated Scorer → Action Executor) and returns the new CaseDetail.
// If SENTINEL_API_URL is set, forwards to the external Java API instead.
export async function POST(req: NextRequest) {
  const rawBody = await req.text()

  if (isApiConnected()) {
    try {
      const res = await proxyPostRaw('/api/ingest', rawBody)
      const data = await res.json()
      return NextResponse.json(data, { status: res.status })
    } catch (err) {
      console.error('[ingest] External API error, falling back to native pipeline:', err)
    }
  }

  // ── Native TypeScript agent pipeline ────────────────────────────────────────
  let tx: TransactionInput
  try {
    tx = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  if (!tx.transaction_id || !tx.customer_id || typeof tx.amount !== 'number') {
    return NextResponse.json(
      { error: 'transaction_id, customer_id and numeric amount are required' },
      { status: 422 }
    )
  }

  try {
    const caseDetail = ingestTransaction(tx)
    return NextResponse.json(caseDetail, { status: 201 })
  } catch (err) {
    console.error('[ingest] Pipeline error:', err)
    return NextResponse.json({ error: 'Agent pipeline failed' }, { status: 500 })
  }
}
