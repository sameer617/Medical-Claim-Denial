// POST /extract  { letter_text, payer_id } -> Denial (unsaved)
//
// Uses strict JSON mode per CLAUDE.md rule #3. Does not write to Postgres —
// caller (frontend) reviews/edits the extracted fields, then persists via a
// follow-up insert. Never throws across the boundary.

import { corsPreflight, jsonResponse } from "../../shared/cors.ts";
import { chatJson } from "../../shared/llm.ts";
import type { ApiResult, Denial } from "../../shared/types.ts";

type ExtractInput = { letter_text: string; payer_id: number };

type ExtractedFields = Omit<Denial, "id" | "status" | "payer_id" | "letter_text">;

const SYSTEM_PROMPT = `You are a medical claims analyst. Extract structured fields from a payer denial letter.
Return ONLY a single JSON object with exactly these keys:
{
  "patient_ref": string,        // patient identifier or name as it appears, redact nothing
  "claim_number": string,
  "service_date": string,       // ISO 8601 date, "YYYY-MM-DD"
  "cpt_codes": string[],        // CPT/HCPCS procedure codes mentioned
  "icd_codes": string[],        // ICD-10 diagnosis codes mentioned
  "carc_code": string,          // Claim Adjustment Reason Code, e.g. "50", "197"
  "rarc_code": string | null,   // Remittance Advice Remark Code if present, else null
  "denial_reason_raw": string,  // the payer's stated reason, verbatim or tightly paraphrased
  "billed_amount": number       // numeric dollar amount, no currency symbol
}
If a field is not present in the letter, use your best inference from context; for billed_amount default to 0 if truly absent. Do not include any keys other than the ones listed.`;

export default async function handler(req: Request): Promise<Response> {
  const pre = corsPreflight(req);
  if (pre) return pre;

  try {
    const input = (await req.json()) as ExtractInput;
    if (!input.letter_text || !input.payer_id) {
      return jsonResponse({ ok: false, error: "letter_text and payer_id are required" } satisfies ApiResult<never>, 400);
    }

    const fields = await chatJson<ExtractedFields>([
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: input.letter_text },
    ]);

    const denial: Denial = {
      id: 0, // unsaved
      payer_id: input.payer_id,
      patient_ref: fields.patient_ref,
      claim_number: fields.claim_number,
      service_date: fields.service_date,
      cpt_codes: fields.cpt_codes ?? [],
      icd_codes: fields.icd_codes ?? [],
      carc_code: fields.carc_code,
      rarc_code: fields.rarc_code ?? null,
      denial_reason_raw: fields.denial_reason_raw,
      billed_amount: Number(fields.billed_amount) || 0,
      letter_text: input.letter_text,
      status: "new",
    };

    return jsonResponse({ ok: true, data: denial } satisfies ApiResult<Denial>);
  } catch (err) {
    console.error("[/extract]", err);
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : "extract failed" } satisfies ApiResult<never>,
      500
    );
  }
}
