// POST /research  { denial_id } -> Evidence[]
//
// Pulls: Hydra policy recall + Hydra precedent recall (both scoped to the
// denial's payer sub-tenant) and a You.com live search restricted to that
// payer's domain. Persists results as `evidence` rows.

import { corsPreflight, jsonResponse } from "../../shared/cors.ts";
import { selectOne, insertOne } from "../../shared/db.ts";
import { recallPolicies, recallPrecedents } from "../../shared/hydra.ts";
import { searchPayerPolicy } from "../../shared/youcom.ts";
import type { ApiResult, Denial, Evidence, Payer } from "../../shared/types.ts";

type ResearchInput = { denial_id: number };

function buildQuery(denial: Denial): string {
  const cpt = denial.cpt_codes.join(", ");
  const icd = denial.icd_codes.join(", ");
  return `CARC ${denial.carc_code} denial reason: ${denial.denial_reason_raw}. CPT: ${cpt}. ICD-10: ${icd}.`;
}

export default async function handler(req: Request): Promise<Response> {
  const pre = corsPreflight(req);
  if (pre) return pre;

  try {
    const input = (await req.json()) as ResearchInput;
    if (!input.denial_id) {
      return jsonResponse({ ok: false, error: "denial_id is required" } satisfies ApiResult<never>, 400);
    }

    const denial = await selectOne<Denial>("denials", (q) => q.eq("id", input.denial_id));
    if (!denial) {
      return jsonResponse({ ok: false, error: `denial ${input.denial_id} not found` } satisfies ApiResult<never>, 404);
    }

    const payer = await selectOne<Payer>("payers", (q) => q.eq("id", denial.payer_id));
    if (!payer) {
      return jsonResponse({ ok: false, error: `payer ${denial.payer_id} not found` } satisfies ApiResult<never>, 404);
    }

    const query = buildQuery(denial);

    const [policyHits, precedentHits, webHits] = await Promise.all([
      recallPolicies(payer.hydra_sub_tenant_id, query),
      recallPrecedents(payer.hydra_sub_tenant_id, query),
      searchPayerPolicy(payer.slug, query).catch((err) => {
        // You.com is a "keep if possible" integration per CLAUDE.md cut list —
        // degrade gracefully rather than failing the whole research call.
        console.error("[/research] you.com search failed, continuing without it", err);
        return [];
      }),
    ]);

    const rows: Array<Omit<Evidence, "id">> = [
      ...policyHits.map((h) => ({
        denial_id: denial.id,
        source_type: "hydra" as const,
        title: h.title,
        url: h.url,
        snippet: h.snippet,
        score: h.score,
      })),
      ...precedentHits.map((h) => ({
        denial_id: denial.id,
        source_type: "precedent" as const,
        title: h.title,
        url: h.url,
        snippet: h.snippet,
        score: h.score,
      })),
      ...webHits.map((h) => ({
        denial_id: denial.id,
        source_type: "youcom" as const,
        title: h.title,
        url: h.url,
        snippet: h.snippet,
        score: 0.5, // You.com does not return a relevance score; use a neutral default
      })),
    ];

    const evidence: Evidence[] = [];
    for (const row of rows) {
      const inserted = await insertOne<Evidence>("evidence", row);
      if (inserted) evidence.push(inserted);
    }

    return jsonResponse({ ok: true, data: evidence } satisfies ApiResult<Evidence[]>);
  } catch (err) {
    console.error("[/research]", err);
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : "research failed" } satisfies ApiResult<never>,
      500
    );
  }
}
