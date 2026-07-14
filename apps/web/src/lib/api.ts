// Thin client for Insforge edge functions. NEVER put Hydra/You.com/LLM keys
// here — the frontend only knows the Insforge project URL. All third-party
// calls are proxied through the edge functions themselves.

import type {
  ApiResult,
  Appeal,
  Denial,
  Evidence,
  OutcomeResult,
} from "../types";

const FUNCTIONS_BASE_URL = `${import.meta.env.VITE_INSFORGE_PROJECT_URL}/functions`;

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${FUNCTIONS_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let result: ApiResult<T>;
  try {
    result = JSON.parse(text) as ApiResult<T>;
  } catch {
    // Non-JSON response (e.g. a gateway timeout HTML page) — the request may
    // still have completed on the backend; surface a clear message instead of
    // the raw parse error.
    throw new Error(
      res.ok
        ? "Server returned an unexpected response. It may still be processing — check back shortly."
        : `Request failed (${res.status}). It may still be processing — check back shortly.`
    );
  }
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.data;
}

export const api = {
  extract: (letter_text: string, payer_id: number) =>
    post<Denial>("/extract", { letter_text, payer_id }),

  research: (denial_id: number) => post<Evidence[]>("/research", { denial_id }),

  score: (denial_id: number, evidence: Evidence[]) =>
    post<{ score: number; rationale: string }>("/score", { denial_id, evidence }),

  draft: (denial_id: number) => post<Appeal>("/draft", { denial_id }),

  regenerate: (appeal_id: number, hint: string) =>
    post<Appeal>("/regenerate", { appeal_id, hint }),

  outcome: (appeal_id: number, result: OutcomeResult, notes?: string) =>
    post<{ ok: true }>("/outcome", { appeal_id, result, notes }),
};
