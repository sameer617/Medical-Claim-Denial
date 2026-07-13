-- Denial Loop — schema + fixtures. Source of truth for Postgres.
-- Safe to re-run: CREATE TABLE IF NOT EXISTS + ON CONFLICT DO NOTHING everywhere.

CREATE TABLE IF NOT EXISTS payers (
  id                    SERIAL PRIMARY KEY,
  name                  TEXT NOT NULL,
  slug                  TEXT NOT NULL UNIQUE,           -- aetna | uhc | cigna | bcbs | cms-medicare
  hydra_sub_tenant_id   TEXT NOT NULL,                  -- maps DB payer -> Hydra sub-tenant
  include_domain        TEXT NOT NULL                   -- You.com include_domains
);

CREATE TABLE IF NOT EXISTS denials (
  id                  SERIAL PRIMARY KEY,
  payer_id            INTEGER NOT NULL REFERENCES payers(id),
  patient_ref         TEXT NOT NULL,
  claim_number        TEXT NOT NULL,
  service_date        DATE NOT NULL,
  cpt_codes           TEXT[] NOT NULL DEFAULT '{}',
  icd_codes           TEXT[] NOT NULL DEFAULT '{}',
  carc_code           TEXT NOT NULL,
  rarc_code           TEXT,
  denial_reason_raw   TEXT NOT NULL,
  billed_amount       NUMERIC(10,2) NOT NULL,
  letter_text         TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'new'
                        CHECK (status IN ('new','drafted','filed','resolved')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (payer_id, claim_number)
);

CREATE TABLE IF NOT EXISTS evidence (
  id            SERIAL PRIMARY KEY,
  denial_id     INTEGER NOT NULL REFERENCES denials(id) ON DELETE CASCADE,
  source_type   TEXT NOT NULL CHECK (source_type IN ('hydra','youcom','precedent')),
  title         TEXT NOT NULL,
  url           TEXT,
  snippet       TEXT NOT NULL,
  score         NUMERIC(4,3) NOT NULL CHECK (score >= 0 AND score <= 1),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS appeals (
  id                    SERIAL PRIMARY KEY,
  denial_id             INTEGER NOT NULL REFERENCES denials(id) ON DELETE CASCADE,
  draft_md              TEXT NOT NULL,
  cited_evidence_ids    INTEGER[] NOT NULL DEFAULT '{}',
  appealability_score   INTEGER NOT NULL CHECK (appealability_score >= 0 AND appealability_score <= 100),
  rationale             TEXT NOT NULL,
  version               INTEGER NOT NULL DEFAULT 1,
  status                TEXT NOT NULL DEFAULT 'draft'
                          CHECK (status IN ('draft','filed','resolved')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS outcomes (
  id            SERIAL PRIMARY KEY,
  appeal_id     INTEGER NOT NULL REFERENCES appeals(id) ON DELETE CASCADE,
  result        TEXT NOT NULL CHECK (result IN ('overturned','upheld','partial')),
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Dev-only cache table for You.com responses, keyed by query hash, so repeated
-- demo runs don't re-spend search credits. Not part of the frozen data contracts.
CREATE TABLE IF NOT EXISTS youcom_cache (
  query_hash    TEXT PRIMARY KEY,
  payer_slug    TEXT NOT NULL,
  query_text    TEXT NOT NULL,
  response_json JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_denials_payer_id ON denials(payer_id);
CREATE INDEX IF NOT EXISTS idx_evidence_denial_id ON evidence(denial_id);
CREATE INDEX IF NOT EXISTS idx_appeals_denial_id ON appeals(denial_id);
CREATE INDEX IF NOT EXISTS idx_outcomes_appeal_id ON outcomes(appeal_id);

-- --- Fixtures: payers (one sub-tenant per payer, per CLAUDE.md) ---

INSERT INTO payers (name, slug, hydra_sub_tenant_id, include_domain) VALUES
  ('Aetna',                 'aetna',        'aetna',        'aetna.com'),
  ('UnitedHealthcare',      'uhc',          'uhc',          'uhcprovider.com'),
  ('Cigna',                 'cigna',        'cigna',        'cigna.com'),
  ('Blue Cross Blue Shield','bcbs',         'bcbs',         'bcbs.com'),
  ('CMS Medicare',          'cms-medicare', 'cms-medicare', 'cms.gov')
ON CONFLICT (slug) DO NOTHING;
