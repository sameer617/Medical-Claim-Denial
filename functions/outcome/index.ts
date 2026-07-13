// POST /outcome  { appeal_id, result, notes? } -> { ok: true }
//
// Records the real-world outcome AND writes it back into the payer's Hydra
// sub-tenant memory via addOutcomeMemory. This is the learning loop —
// DO NOT SKIP (see CLAUDE.md "the learning loop — DO NOT CUT").

import { corsPreflight, jsonResponse } from "../../shared/cors.ts";
import { selectOne, insertOne, updateWhere } from "../../shared/db.ts";
import { addOutcomeMemory } from "../../shared/hydra.ts";
import type { Appeal, ApiResult, Denial, OutcomeResult, Payer } from "../../shared/types.ts";

type OutcomeInput = { appeal_id: number; result: OutcomeResult; notes?: string };

const VALID_RESULTS: OutcomeResult[] = ["overturned", "upheld", "partial"];

export default async function handler(req: Request): Promise<Response> {
  const pre = corsPreflight(req);
  if (pre) return pre;

  try {
    const input = (await req.json()) as OutcomeInput;
    if (!input.appeal_id || !VALID_RESULTS.includes(input.result)) {
      return jsonResponse(
        { ok: false, error: "appeal_id and a valid result (overturned|upheld|partial) are required" } satisfies ApiResult<never>,
        400
      );
    }

    const appeal = await selectOne<Appeal>("appeals", (q) => q.eq("id", input.appeal_id));
    if (!appeal) {
      return jsonResponse({ ok: false, error: `appeal ${input.appeal_id} not found` } satisfies ApiResult<never>, 404);
    }

    const denial = await selectOne<Denial>("denials", (q) => q.eq("id", appeal.denial_id));
    if (!denial) {
      return jsonResponse({ ok: false, error: `denial ${appeal.denial_id} not found` } satisfies ApiResult<never>, 404);
    }

    const payer = await selectOne<Payer>("payers", (q) => q.eq("id", denial.payer_id));
    if (!payer) {
      return jsonResponse({ ok: false, error: `payer ${denial.payer_id} not found` } satisfies ApiResult<never>, 404);
    }

    await insertOne("outcomes", { appeal_id: appeal.id, result: input.result, notes: input.notes ?? null });

    const resolvedStatus = "resolved" as const;
    await updateWhere("appeals", { status: resolvedStatus }, (q) => q.eq("id", appeal.id));
    await updateWhere("denials", { status: resolvedStatus }, (q) => q.eq("id", denial.id));

    // The learning loop — write the outcome back into Hydra so future
    // /research and /score calls for this payer see this precedent.
    await addOutcomeMemory(payer.hydra_sub_tenant_id, {
      denialSummary: `CARC ${denial.carc_code}: ${denial.denial_reason_raw}`,
      carcCode: denial.carc_code,
      appealSummary: appeal.rationale,
      result: input.result,
      notes: input.notes ?? null,
    });

    return jsonResponse({ ok: true, data: { ok: true } } satisfies ApiResult<{ ok: true }>);
  } catch (err) {
    console.error("[/outcome]", err);
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : "outcome failed" } satisfies ApiResult<never>,
      500
    );
  }
}
