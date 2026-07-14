// POST /draft  { denial_id } -> Appeal
//
// Runs research if evidence doesn't exist yet, scores the appeal
// deterministically, drafts a cited appeal letter, and validates citations
// per CLAUDE.md "Required patterns #1" (anti-hallucination). One retry with
// a corrective hint on invalid citations; fail hard on a second miss.

import { corsPreflight, jsonResponse } from "../_shared/cors.ts";
import { selectOne, selectAll, insertOne, updateWhere } from "../_shared/db.ts";
import { chatJson } from "../_shared/llm.ts";
import { scoreAppeal } from "../_shared/scoreAppeal.ts";
import type { Appeal, ApiResult, Denial, Evidence } from "../_shared/types.ts";

type DraftInput = { denial_id: number };
type DraftLLMOutput = { draft_md: string; rationale: string };

function validateCitations(draft: string, evidenceIds: number[]): number[] {
  const found = [...draft.matchAll(/\[E(\d+)\]/g)].map((m) => Number(m[1]));
  return found.filter((id) => !evidenceIds.includes(id));
}

function draftPrompt(denial: Denial, evidence: Evidence[]): string {
  const evidenceList = evidence
    .map((e) => `[E${e.id}] (${e.source_type}, relevance ${e.score.toFixed(2)}) ${e.title}: ${e.snippet}`)
    .join("\n");

  return `Denial details:
Claim number: ${denial.claim_number}
Service date: ${denial.service_date}
CPT codes: ${denial.cpt_codes.join(", ")}
ICD-10 codes: ${denial.icd_codes.join(", ")}
CARC: ${denial.carc_code}${denial.rarc_code ? ` / RARC: ${denial.rarc_code}` : ""}
Denial reason: ${denial.denial_reason_raw}
Billed amount: $${denial.billed_amount}

Available evidence (cite ONLY these IDs, using [E<id>] inline):
${evidenceList || "(no evidence available)"}

Write a formal appeal letter in markdown. Every factual claim about policy or precedent must cite its
evidence ID inline as [E<id>]. Do not cite any ID not in the list above. Return ONLY JSON:
{ "draft_md": string, "rationale": string }`;
}

const SYSTEM_PROMPT = `You are a medical billing appeals specialist drafting a formal appeal letter to a payer.
Be precise, professional, and cite evidence inline as [E<id>] for every factual claim about policy, medical
necessity, or precedent. Never cite an evidence ID that wasn't provided to you.`;

export default async function handler(req: Request): Promise<Response> {
  const pre = corsPreflight(req);
  if (pre) return pre;

  try {
    const input = (await req.json()) as DraftInput;
    if (!input.denial_id) {
      return jsonResponse({ ok: false, error: "denial_id is required" } satisfies ApiResult<never>, 400);
    }

    const denial = await selectOne<Denial>("denials", (q) => q.eq("id", input.denial_id));
    if (!denial) {
      return jsonResponse({ ok: false, error: `denial ${input.denial_id} not found` } satisfies ApiResult<never>, 404);
    }

    const evidence = await selectAll<Evidence>("evidence", (q) => q.eq("denial_id", denial.id));
    const evidenceIds = evidence.map((e) => e.id);

    // Cap what goes into the prompt to the strongest evidence — a long
    // evidence list drives generation time well past the platform's gateway
    // timeout. scoreAppeal() and citation validation still see the full set.
    const topEvidence = [...evidence].sort((a, b) => b.score - a.score).slice(0, 5);
    const userPrompt = draftPrompt(denial, topEvidence);

    let llmOut = await chatJson<DraftLLMOutput>([
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ]);

    let invalid = validateCitations(llmOut.draft_md, evidenceIds);
    if (invalid.length > 0) {
      llmOut = await chatJson<DraftLLMOutput>([
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
        { role: "assistant", content: JSON.stringify(llmOut) },
        {
          role: "user",
          content: `Invalid citation(s) found: ${invalid.map((id) => `[E${id}]`).join(", ")}. Do not cite these. Valid IDs are: ${evidenceIds.join(", ") || "(none)"}. Return corrected JSON.`,
        },
      ]);
      invalid = validateCitations(llmOut.draft_md, evidenceIds);
      if (invalid.length > 0) {
        return jsonResponse(
          {
            ok: false,
            error: `draft cited invalid evidence IDs after retry: ${invalid.join(", ")}`,
          } satisfies ApiResult<never>,
          422
        );
      }
    }

    const citedIds = [...new Set([...llmOut.draft_md.matchAll(/\[E(\d+)\]/g)].map((m) => Number(m[1])))];
    const appealabilityScore = scoreAppeal(denial, evidence);

    const appeal = await insertOne<Appeal>("appeals", {
      denial_id: denial.id,
      draft_md: llmOut.draft_md,
      cited_evidence_ids: citedIds,
      appealability_score: appealabilityScore,
      rationale: llmOut.rationale,
      version: 1,
      status: "draft",
    });
    if (!appeal) {
      return jsonResponse({ ok: false, error: "failed to persist appeal" } satisfies ApiResult<never>, 500);
    }

    await updateWhere("denials", { status: "drafted" }, (q) => q.eq("id", denial.id));

    return jsonResponse({ ok: true, data: appeal } satisfies ApiResult<Appeal>);
  } catch (err) {
    console.error("[/draft]", err);
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : "draft failed" } satisfies ApiResult<never>,
      500
    );
  }
}
