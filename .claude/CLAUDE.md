# CLAUDE.md

Guidance for Claude Code working in this repo. Read this before writing any code.

## Project

**Denial Loop** — AI agent that reads a medical claim denial letter, retrieves
supporting policy evidence, scores whether the appeal is worth fighting, drafts
a cited appeal letter, and records outcomes so future drafts get smarter.

Hackathon build, 5–6 hour budget, two devs (Person A: backend/agent, Person B:
frontend/data). Prioritize one working end-to-end loop over feature breadth.

## Stack

- **Insforge** — Postgres, edge functions (Deno/TypeScript), auth, storage,
  hosting, OpenAI-compatible LLM gateway. Operated via Insforge MCP.
- **Hydra DB** — memory + knowledge retrieval (payer policies, appeal precedents).
  Python SDK `hydra-db-python` OR REST (`api.hydradb.com/<group>/<method>`).
- **You.com Web Search API** — live grounding for current payer policies.
  REST, `X-API-Key` header.
- **Frontend** — React + Vite + TypeScript, Tailwind (or shadcn/ui). Deployed
  via Insforge site deployment.
- **LLM** — routed through Insforge Model Gateway (OpenAI-compatible).
  Default model: `claude-sonnet-4-6`.

## Repo layout

```
/
├─ CLAUDE.md                    # this file
├─ README.md
├─ .env.example                 # committed
├─ .env                         # gitignored, source of truth for both devs
├─ .gitignore
├─ package.json                 # root workspace
├─ apps/
│  └─ web/                      # React + Vite frontend
│     ├─ src/
│     │  ├─ pages/              # QueueView, DenialDetail
│     │  ├─ components/         # EvidenceChip, OutcomeModal, etc.
│     │  ├─ lib/api.ts          # thin client for edge functions
│     │  └─ types.ts            # SHARED with backend, see "Data contracts"
│     └─ vite.config.ts
├─ functions/                   # Insforge edge functions
│  ├─ extract/index.ts
│  ├─ research/index.ts
│  ├─ score/index.ts
│  ├─ draft/index.ts
│  ├─ regenerate/index.ts
│  ├─ outcome/index.ts
│  ├─ seed/index.ts             # dev only
│  └─ _shared/                  # types.ts, llm.ts, hydra.ts, youcom.ts
├─ scripts/
│  ├─ ingest_policies.py        # one-shot Hydra ingestion (Person B)
│  ├─ gen_denials.py            # LLM-generated synthetic letters
│  └─ seed.sql                  # payers + denials fixtures
└─ data/
   ├─ policies/                 # curated payer policy .txt files
   └─ denials/                  # 15 synthetic denial letters as .txt
```

## Setup

```bash
# One-time
pnpm install
cp .env.example .env            # then fill in secrets from shared vault

# Dev
pnpm --filter web dev           # frontend on :5173
insforge functions dev          # edge functions on :7130

# Seed (idempotent)
python scripts/ingest_policies.py
psql "$INSFORGE_DB_URL" -f scripts/seed.sql

# Deploy
pnpm --filter web build
insforge deploy                 # deploys functions AND the built web app
```

## Environment variables

All required. Missing vars cause silent 500s in production — always verify in
the Insforge dashboard AFTER deploy.

```
INSFORGE_PROJECT_URL       # https://<project>.insforge.app
INSFORGE_API_KEY           # backend calls to LLM gateway + DB
INSFORGE_DB_URL            # for scripts/ only
HYDRA_DB_API_KEY           # exact name — SDK reads this env var
HYDRA_TENANT_ID            # "denial-loop"
YOU_API_KEY
YOU_BASE_URL               # https://api.you.com/v1
LLM_BASE_URL               # <INSFORGE_PROJECT_URL>/model-gateway/v1
LLM_MODEL                  # claude-sonnet-4-6
APP_ENV                    # dev | prod
DEMO_USER_ID               # demo-billing-team
```

Frontend `.env` uses `VITE_` prefix and only receives the Insforge project URL
and anon-key equivalent — **NEVER** put Hydra, You.com, or LLM keys in the
frontend. Route all third-party calls through edge functions.

## Data contracts

These types are shared across frontend, backend, and Hydra memory writes.
Freeze at project start; do not rename fields.

```ts
// functions/_shared/types.ts AND apps/web/src/types.ts

export type Denial = {
  id: number;
  payer_id: number;
  patient_ref: string;
  claim_number: string;
  service_date: string;         // ISO date
  cpt_codes: string[];
  icd_codes: string[];
  carc_code: string;            // "50", "197", etc.
  rarc_code: string | null;
  denial_reason_raw: string;
  billed_amount: number;
  letter_text: string;
  status: "new" | "drafted" | "filed" | "resolved";
};

export type Evidence = {
  id: number;
  denial_id: number;
  source_type: "hydra" | "youcom" | "precedent";
  title: string;
  url: string | null;
  snippet: string;
  score: number;                // 0..1
};

export type Appeal = {
  id: number;
  denial_id: number;
  draft_md: string;             // markdown with inline [E<id>] citations
  cited_evidence_ids: number[];
  appealability_score: number;  // 0..100 (integer)
  rationale: string;
  version: number;
  status: "draft" | "filed" | "resolved";
};

export type Outcome = {
  id: number;
  appeal_id: number;
  result: "overturned" | "upheld" | "partial";
  notes: string | null;
  created_at: string;
};
```

## Postgres schema (source of truth)

See `scripts/seed.sql` for the full DDL. Six tables: `payers`, `denials`,
`evidence`, `appeals`, `outcomes`, plus the auth table Insforge provides.

**Rules:**
- Never add a column without updating the shared TypeScript types in the same commit.
- Use `payers.hydra_sub_tenant_id` to map DB payer → Hydra sub-tenant. Do not
  hardcode payer sub-tenant IDs anywhere else.
- All timestamps `TIMESTAMPTZ`, all money `NUMERIC(10,2)`.

## Edge function contracts

Every function returns `{ ok: true, data }` or `{ ok: false, error }`. Never
throw across the boundary; catch, log, return structured error.

| Function      | Method | Input                                    | Output              |
|---------------|--------|------------------------------------------|---------------------|
| `/extract`    | POST   | `{ letter_text, payer_id }`              | `Denial` (unsaved)  |
| `/research`   | POST   | `{ denial_id }`                          | `Evidence[]`        |
| `/score`      | POST   | `{ denial_id, evidence }`                | `{ score, rationale }` |
| `/draft`      | POST   | `{ denial_id }`                          | `Appeal`            |
| `/regenerate` | POST   | `{ appeal_id, hint }`                    | `Appeal`            |
| `/outcome`    | POST   | `{ appeal_id, result, notes? }`          | `{ ok: true }`      |
| `/seed`       | POST   | `{ }` (dev only, gated by `APP_ENV`)     | `{ counts }`        |

## Sponsor integration rules

### Insforge

- Operate the backend through Insforge MCP when scaffolding. First prompt in
  every session: *"I'm using InsForge as my backend platform, call InsForge MCP's
  fetch-docs tool to learn about InsForge instructions."*
- LLM calls go through the **Model Gateway** (`LLM_BASE_URL`), not directly to
  Anthropic. This keeps credentials in one place and gives you logging.
- Every edge function must set CORS headers explicitly — do not assume the
  runtime does it.
- Verify env vars in the Insforge dashboard after deploy; local `.env` does not
  propagate.

### Hydra DB

- One tenant (`denial-loop`), one **sub-tenant per payer** (`aetna`, `uhc`,
  `cigna`, `bcbs`, `cms-medicare`). Never query across sub-tenants.
- Ingestion is async. After `upload.knowledge`, poll `upload.verify_processing`
  until `indexing_status === "completed"` before running any queries. Failing
  to poll causes "empty results" bugs at demo time.
- Query patterns:
  - Policies → `recall.full_recall(alpha=0.7, recency_bias=0.2, max_results=6)`
  - Precedents (past wins) → `recall.recall_preferences(max_results=4)`
- Write outcomes back via `upload.add_memory` on the payer's sub-tenant. This
  is the learning loop — **do not skip it**.
- If a policy PDF retrieves badly, re-ingest its plain text via `add_memory`
  as markdown instead of `upload.knowledge`.

### You.com

- Endpoint: `GET ${YOU_BASE_URL}/search`.
- Header: `X-API-Key: ${YOU_API_KEY}`.
- **Always** set `include_domains` per payer — otherwise results are SEO junk.
  Mapping:
  - `aetna` → `aetna.com`
  - `uhc` → `uhcprovider.com`
  - `cigna` → `cigna.com`
  - `bcbs` → `bcbs.com`
  - `cms-medicare` → `cms.gov`
- Cache responses in Postgres by query hash during development. Re-running the
  demo 6 times without caching will burn credits and slow you down.

## Required patterns

### 1. Citation validation (anti-hallucination)

Every draft must cite evidence inline as `[E<id>]`. After the LLM returns,
run this check and reject invalid drafts:

```ts
function validateCitations(draft: string, evidenceIds: number[]): number[] {
  const found = [...draft.matchAll(/\[E(\d+)\]/g)].map(m => Number(m[1]));
  return found.filter(id => !evidenceIds.includes(id));
}

const invalid = validateCitations(draftMd, evidence.map(e => e.id));
if (invalid.length > 0) {
  // one retry with a corrective hint; else fail hard
  return retryWithHint(`Do not cite [E${invalid[0]}]. Valid IDs: ${evidence.map(e => e.id).join(", ")}`);
}
```

### 2. Deterministic scoring

The appealability score is a **plain TypeScript function**, not an LLM output.
The LLM produces the rationale *string*, never the number. See
`functions/score/index.ts`. The scoring function is the defensible technical
claim of this project — do not replace it with a prompt.

### 3. Strict JSON from LLM

`/extract` and `/draft` require structured output. Always use
`response_format: { type: "json_object" }` on the model gateway call, and
`JSON.parse` inside a try/catch with one retry on parse failure.

### 4. Idempotent seeds

`scripts/seed.sql` and `scripts/ingest_policies.py` must be safe to re-run.
Use `ON CONFLICT DO NOTHING` in SQL and `upsert=True` in Hydra calls.

## Forbidden patterns

- **No LLM keys in the frontend.** Ever. Proxy through edge functions.
- **No PDF/OCR pipeline.** Denials are seeded as text. If a judge asks, the
  answer is "ingestion is a solved commodity, we spent our time on the
  reasoning layer." Do not spend 90 minutes on `pdfplumber`.
- **No cross-payer Hydra queries.** Always filter by sub-tenant.
- **No renaming schema fields mid-build.** Add columns; do not rename.
- **No new dependencies without asking the other dev.** Dependency drift
  between the two of you kills the last hour.
- **No changes to `functions/_shared/types.ts` without updating both frontend
  and backend usage in the same commit.**

## Testing

Not a lot of time for real tests. Do this instead:

- `scripts/smoke.sh` calls each edge function with a fixture payload and
  greps the response. Run it after every significant change to the backend.
- One golden denial letter in `data/denials/golden.txt` — the extract output
  is checked into the repo. If `/extract` no longer produces that JSON, the
  prompt regressed.

## Deployment

```bash
pnpm --filter web build
insforge deploy
```

**Post-deploy checklist:**
1. Open the deployed URL in a private browser window (no cached auth).
2. Confirm every env var is set in the Insforge dashboard.
3. Run one denial end-to-end.
4. Mark it overturned, open a similar denial, confirm precedent citation appears.
5. If any of the above fails, roll back with `insforge deploy --rollback`
   before debugging.

## When you're behind schedule

Cut in this order — nothing above gets cut until everything below is gone:

1. PDF export of the appeal
2. `/regenerate` endpoint
3. Data reset button (do it via SQL between demo runs)
4. Multi-payer support (demo one payer)
5. You.com integration (weakens the story, keep if possible)
6. **The learning loop — DO NOT CUT.** It's the demo moment. Everything else
   goes first.

## Session-start prompt for Claude Code

When resuming work in a new session, paste this:

> Read CLAUDE.md. Then check `git status` and tell me what's in flight. Do not
> start writing code until I confirm the plan.
