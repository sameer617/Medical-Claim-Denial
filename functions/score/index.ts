// POST /score  { denial_id, evidence } -> { score, rationale }
//
// The appealability score is a PLAIN TYPESCRIPT FUNCTION, never an LLM output.
// The LLM only produces the rationale string. Do not replace scoreAppeal()
// with a prompt — this determinism is the defensible technical claim of the
// project (see CLAUDE.md "Required patterns #2").

import { corsPreflight, jsonResponse } from "../../shared/cors.ts";
import { selectOne } from "../../shared/db.ts";
import { chatText } from "../../shared/llm.ts";
import { scoreAppeal } from "../../shared/scoreAppeal.ts";
import type { ApiResult, Denial, Evidence } from "../../shared/types.ts";

type ScoreInput = { denial_id: number; evidence: Evidence[] };
type ScoreOutput = { score: number; rationale: string };

const RATIONALE_SYSTEM_PROMPT = `You are a medical claims appeals analyst. You will be given a denial and a
list of evidence, plus a pre-computed appealability score (0-100, already decided by a separate deterministic
system — do not recalculate or contradict it). Write a concise 2-4 sentence rationale explaining, in plain
language, why this score makes sense given the CARC code, the evidence found, and the claim amount. Do not
invent evidence beyond what's listed. Return ONLY a JSON object: { "rationale": string }`;

export default async function handler(req: Request): Promise<Response> {
  const pre = corsPreflight(req);
  if (pre) return pre;

  try {
    const input = (await req.json()) as ScoreInput;
    if (!input.denial_id || !Array.isArray(input.evidence)) {
      return jsonResponse({ ok: false, error: "denial_id and evidence are required" } satisfies ApiResult<never>, 400);
    }

    const denial = await selectOne<Denial>("denials", (q) => q.eq("id", input.denial_id));
    if (!denial) {
      return jsonResponse({ ok: false, error: `denial ${input.denial_id} not found` } satisfies ApiResult<never>, 404);
    }

    const score = scoreAppeal(denial, input.evidence);

    const evidenceSummary = input.evidence
      .map((e) => `- [${e.source_type}] ${e.title} (score ${e.score.toFixed(2)}): ${e.snippet.slice(0, 200)}`)
      .join("\n");

    const raw = await chatText([
      { role: "system", content: RATIONALE_SYSTEM_PROMPT },
      {
        role: "user",
        content: `CARC: ${denial.carc_code}\nDenial reason: ${denial.denial_reason_raw}\nBilled amount: $${denial.billed_amount}\nAppealability score: ${score}\n\nEvidence:\n${evidenceSummary || "(none found)"}`,
      },
    ]);

    let rationale: string;
    try {
      rationale = (JSON.parse(raw) as { rationale: string }).rationale;
    } catch {
      // Rationale is prose support text, not a structural contract — fall back
      // to the raw text rather than failing the whole score call.
      rationale = raw;
    }

    return jsonResponse({ ok: true, data: { score, rationale } } satisfies ApiResult<ScoreOutput>);
  } catch (err) {
    console.error("[/score]", err);
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : "score failed" } satisfies ApiResult<never>,
      500
    );
  }
}
