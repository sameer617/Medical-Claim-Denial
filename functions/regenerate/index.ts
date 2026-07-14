// POST /regenerate  { appeal_id, hint } -> Appeal
//
// Re-drafts an existing appeal with a user-supplied hint (e.g. "emphasize
// medical necessity", "shorten it"), bumping the version. Same citation
// validation as /draft — never relax that rule for a regenerate.

import { corsPreflight, jsonResponse } from "../_shared/cors.ts";
import { selectOne, selectAll, insertOne } from "../_shared/db.ts";
import { chatJson } from "../_shared/llm.ts";
import { scoreAppeal } from "../_shared/scoreAppeal.ts";
import type { Appeal, ApiResult, Denial, Evidence } from "../_shared/types.ts";

type RegenerateInput = { appeal_id: number; hint: string };
type DraftLLMOutput = { draft_md: string; rationale: string };

function validateCitations(draft: string, evidenceIds: number[]): number[] {
  const found = [...draft.matchAll(/\[E(\d+)\]/g)].map((m) => Number(m[1]));
  return found.filter((id) => !evidenceIds.includes(id));
}

const SYSTEM_PROMPT = `You are a medical billing appeals specialist revising a draft appeal letter to a payer
based on user feedback. Be precise, professional, and cite evidence inline as [E<id>] for every factual claim
about policy, medical necessity, or precedent. Never cite an evidence ID that wasn't provided to you.`;

function regeneratePrompt(denial: Denial, evidence: Evidence[], previousDraft: string, hint: string): string {
  const evidenceList = evidence
    .map((e) => `[E${e.id}] (${e.source_type}, relevance ${e.score.toFixed(2)}) ${e.title}: ${e.snippet}`)
    .join("\n");

  return `Previous draft:
${previousDraft}

User feedback / hint: ${hint}

Denial details:
Claim number: ${denial.claim_number}
CARC: ${denial.carc_code}${denial.rarc_code ? ` / RARC: ${denial.rarc_code}` : ""}
Denial reason: ${denial.denial_reason_raw}

Available evidence (cite ONLY these IDs, using [E<id>] inline):
${evidenceList || "(no evidence available)"}

Revise the letter per the hint. Return ONLY JSON: { "draft_md": string, "rationale": string }`;
}

export default async function handler(req: Request): Promise<Response> {
  const pre = corsPreflight(req);
  if (pre) return pre;

  try {
    const input = (await req.json()) as RegenerateInput;
    if (!input.appeal_id || !input.hint) {
      return jsonResponse({ ok: false, error: "appeal_id and hint are required" } satisfies ApiResult<never>, 400);
    }

    const previous = await selectOne<Appeal>("appeals", (q) => q.eq("id", input.appeal_id));
    if (!previous) {
      return jsonResponse({ ok: false, error: `appeal ${input.appeal_id} not found` } satisfies ApiResult<never>, 404);
    }

    const denial = await selectOne<Denial>("denials", (q) => q.eq("id", previous.denial_id));
    if (!denial) {
      return jsonResponse({ ok: false, error: `denial ${previous.denial_id} not found` } satisfies ApiResult<never>, 404);
    }

    const evidence = await selectAll<Evidence>("evidence", (q) => q.eq("denial_id", denial.id));
    const evidenceIds = evidence.map((e) => e.id);

    // Cap what goes into the prompt to the strongest evidence — see /draft.
    const topEvidence = [...evidence].sort((a, b) => b.score - a.score).slice(0, 5);
    const userPrompt = regeneratePrompt(denial, topEvidence, previous.draft_md, input.hint);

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
          { ok: false, error: `regenerated draft cited invalid evidence IDs after retry: ${invalid.join(", ")}` } satisfies ApiResult<never>,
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
      version: previous.version + 1,
      status: "draft",
    });
    if (!appeal) {
      return jsonResponse({ ok: false, error: "failed to persist regenerated appeal" } satisfies ApiResult<never>, 500);
    }

    return jsonResponse({ ok: true, data: appeal } satisfies ApiResult<Appeal>);
  } catch (err) {
    console.error("[/regenerate]", err);
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : "regenerate failed" } satisfies ApiResult<never>,
      500
    );
  }
}
