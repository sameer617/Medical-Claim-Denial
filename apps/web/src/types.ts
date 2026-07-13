// Denial Loop — shared data contracts.
//
// FROZEN. This file is duplicated verbatim at apps/web/src/types.ts.
// Per CLAUDE.md: never rename a field; add columns only; any change here must
// update BOTH copies AND all usage in the SAME commit. Keep the two in sync.

export type DenialStatus = "new" | "drafted" | "filed" | "resolved";
export type EvidenceSource = "hydra" | "youcom" | "precedent";
export type AppealStatus = "draft" | "filed" | "resolved";
export type OutcomeResult = "overturned" | "upheld" | "partial";

export type Denial = {
  id: number;
  payer_id: number;
  patient_ref: string;
  claim_number: string;
  service_date: string; // ISO date
  cpt_codes: string[];
  icd_codes: string[];
  carc_code: string; // "50", "197", etc.
  rarc_code: string | null;
  denial_reason_raw: string;
  billed_amount: number;
  letter_text: string;
  status: DenialStatus;
};

export type Evidence = {
  id: number;
  denial_id: number;
  source_type: EvidenceSource;
  title: string;
  url: string | null;
  snippet: string;
  score: number; // 0..1
};

export type Appeal = {
  id: number;
  denial_id: number;
  draft_md: string; // markdown with inline [E<id>] citations
  cited_evidence_ids: number[];
  appealability_score: number; // 0..100 (integer)
  rationale: string;
  version: number;
  status: AppealStatus;
};

export type Outcome = {
  id: number;
  appeal_id: number;
  result: OutcomeResult;
  notes: string | null;
  created_at: string; // ISO timestamptz
};

// --- Edge function envelope (never throw across the boundary) ---

export type Ok<T> = { ok: true; data: T };
export type Err = { ok: false; error: string };
export type ApiResult<T> = Ok<T> | Err;

// --- Payer (schema table, not in the original contract block but shared) ---

export type Payer = {
  id: number;
  name: string;
  slug: string; // aetna | uhc | cigna | bcbs | cms-medicare
  hydra_sub_tenant_id: string;
  include_domain: string; // for You.com include_domains
};
