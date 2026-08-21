# Sentinel AI — Node Edition

A multi-agent fraud detection & case management platform, ported end-to-end to **TypeScript/Node**. The original project ran its 5-agent pipeline on Java 17 + Google ADK + Gemini; this edition re-implements every agent as **deterministic, explainable TypeScript tools** that run in-process inside Next.js — no JVM, no GCP credentials, fully offline-capable. An LLM layer can be added later behind the same interfaces.

## What's different from the original

| | Original (`sentinel-ai`) | This build (`sentinel-node`) |
|---|---|---|
| Agent runtime | Java 17 + Google ADK + Gemini | Native TypeScript (`src/agents/`) |
| `/api/ingest` | Proxied to Java Cloud Run API | Runs the full 5-agent pipeline in-process |
| Credentials | GCP project + service account + Gemini key | None required |
| Data store | Java in-memory + mock fallback | Shared in-memory DB (`globalThis`) — ingested cases appear live on every page |

## The 5-Agent Pipeline

```
POST /api/ingest
   │
   ▼
SentinelOrchestrator (src/agents/orchestrator.ts)
   ├─ #1 TransactionPatternAnalyzer   — global anomalies: amount z-score, impossible
   │                                    travel (Haversine), high-risk corridors,
   │                                    IP/country mismatch, risky category × CNP
   ├─ #2 BehavioralRiskDetector       — 8 personal-history signals: amount σ, geo
   │                                    deviation, new device, new IP range, merchant
   │                                    novelty, time deviation, burst, new account
   ├─ #3 EvidenceBuilderAgent         — flag merger + audit-ready summary composer
   ├─ #4 AggregatedRiskScorer         — weighted blend (0.5/0.5) + corroboration
   │                                    boost + calibration + severity classifier
   └─ #5 ActionExecutor               — policy-governed tool registry; can ONLY run
                                        registered tools (freeze, notify, step-up,
                                        report, escalate) mapped from the decision
   │
   ▼
Alert + CaseDetail persisted → dashboard, case page, audit trail, analytics all update
```

**Decision policy:** score ≥ 80 → CRITICAL/BLOCK · ≥ 60 → HIGH/STEP_UP_AUTH · ≥ 40 → MEDIUM/REVIEW · else LOW/ALLOW.

Every agent output carries version, flags, per-signal point contributions, and human-readable reasoning. Every pipeline step appends a correlation-ID-linked audit entry stamped with the policy version.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

Open the dashboard → **Ingest Transaction** → submit the pre-loaded Sarah Jenkins scenario (Lagos · CARD_NOT_PRESENT · $4,950 · new device). The pipeline runs and the new case opens automatically with all agent tabs, executed actions, and the audit timeline populated.

### Try it from the CLI

```bash
curl -X POST http://localhost:3000/api/ingest -H 'Content-Type: application/json' -d '{
  "transaction_id": "TX-1001", "customer_id": "CUST-42", "customer_name": "A Kumar",
  "amount": 3800, "currency": "USD", "merchant_category": "ELECTRONICS",
  "channel": "CARD_NOT_PRESENT", "country": "NG", "city": "Lagos",
  "device_id": "DEV-X", "ip_address": "197.10.1.1", "timestamp": "2026-08-21T02:10:00Z",
  "customer_profile": {
    "home_country": "US", "home_city": "New York", "avg_transaction_amount": 150,
    "known_devices": ["DEV-A"], "last_login_location": "New York, US",
    "last_login_time": "2026-08-21T02:00:00Z", "account_age_days": 4,
    "txns_last_hour": 6, "baseline_txns_per_hour": 0.1,
    "typical_merchant_categories": ["GROCERIES"]
  }
}'
```

A benign transaction (normal amount, known device, home city) scores LOW/ALLOW and only files a report — the pipeline discriminates, it doesn't just flag everything.

## API Reference

Same contract as the original:

- `GET /api/alerts?page&limit&severity&status&q`
- `GET /api/cases/{id}` · `POST .../assign | note | escalate | close`
- `GET /api/analytics` — severity mix, 30-day trend, top flags (recomputed live after each ingest)
- `POST /api/ingest` — runs the pipeline, returns the new `CaseDetail` (201)
- Setting `SENTINEL_API_URL` still proxies everything to an external backend, exactly like the original.

## Design principles (kept from the original)

- **Tool-based agents** — all detection logic is explicit code, not prompts
- **Deterministic signals** — z-score, Haversine, prefix matching; same input → same output
- **Explainability first** — per-signal point contributions + reasoning on every output
- **Strict role separation** — pattern = global signals, behavioral = customer-specific
- **Policy-governed actions** — executor cannot improvise; unregistered tools are refused
- **Version tracking** — agent version + policy version on every output and audit entry
