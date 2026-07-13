// Deterministic appealability scoring — a PLAIN TYPESCRIPT FUNCTION, never an
// LLM output. Shared by /score (which also produces the LLM rationale) and
// /draft (which needs the same number when persisting an Appeal). Do not
// replace this with a prompt — see CLAUDE.md "Required patterns #2": this
// determinism is the defensible technical claim of the project.

import type { Denial, Evidence } from "./types.ts";

// CARC codes that are frequently overturned on appeal with the right
// documentation (bundling, medical necessity, prior auth technicalities)
// score higher base weight than codes reflecting hard eligibility/timing
// failures that are rarely reversible.
const CARC_BASE_WEIGHT: Record<string, number> = {
  "50": 60, // non-covered: not deemed medically necessary — often appealable with evidence
  "97": 55, // benefit included in another service — bundling disputes, appealable
  "197": 35, // precert/authorization absent — appealable only if auth was actually obtained
  "16": 40, // claim lacks info — appealable if info can be supplied
  "29": 15, // time limit for filing expired — rarely reversible
  "26": 20, // expenses incurred prior to coverage — rarely reversible
  "119": 25, // benefit maximum reached — rarely reversible
};
const DEFAULT_BASE_WEIGHT = 45;

const MAX_EVIDENCE_BONUS = 30;
const PRECEDENT_BONUS = 10;
const HIGH_VALUE_CLAIM_BONUS = 5;
const HIGH_VALUE_THRESHOLD = 5000;

export function scoreAppeal(denial: Denial, evidence: Evidence[]): number {
  let score = CARC_BASE_WEIGHT[denial.carc_code] ?? DEFAULT_BASE_WEIGHT;

  // Evidence strength: average score of top evidence, scaled into a bonus.
  const relevant = evidence.filter((e) => e.score > 0);
  if (relevant.length > 0) {
    const avgScore = relevant.reduce((sum, e) => sum + e.score, 0) / relevant.length;
    const countFactor = Math.min(relevant.length / 4, 1); // saturate at 4+ pieces of evidence
    score += avgScore * countFactor * MAX_EVIDENCE_BONUS;
  }

  // A precedent win (same payer, similar denial, overturned before) is a
  // strong independent signal — separate bonus from general evidence.
  const hasPrecedent = evidence.some((e) => e.source_type === "precedent" && e.score >= 0.5);
  if (hasPrecedent) score += PRECEDENT_BONUS;

  // High-value claims are worth the appeal effort even at moderate odds —
  // small nudge upward, not a substitute for evidence quality.
  if (denial.billed_amount >= HIGH_VALUE_THRESHOLD) score += HIGH_VALUE_CLAIM_BONUS;

  // Missing RARC alongside a vague reason code is a mild negative signal —
  // less specific denials are harder to rebut point-by-point.
  if (!denial.rarc_code && !denial.denial_reason_raw) score -= 10;

  return Math.max(0, Math.min(100, Math.round(score)));
}
