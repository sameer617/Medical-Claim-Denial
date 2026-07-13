// POST /seed  {} -> { counts }
//
// Dev-only. Gated by APP_ENV so this can never accidentally run in prod.
// Loads data/denials/*.txt through /extract-equivalent parsing is NOT done
// here — this endpoint only seeds payers (already in scripts/seed.sql) plus
// resets denial-derived tables so the demo can be re-run cleanly.

import { corsPreflight, jsonResponse } from "../../shared/cors.ts";
import { deleteAll, selectAll } from "../../shared/db.ts";
import { optionalEnv } from "../../shared/env.ts";
import type { ApiResult, Payer } from "../../shared/types.ts";

type SeedOutput = { counts: Record<string, number> };

export default async function handler(req: Request): Promise<Response> {
  const pre = corsPreflight(req);
  if (pre) return pre;

  try {
    const appEnv = optionalEnv("APP_ENV", "dev");
    if (appEnv === "prod") {
      return jsonResponse({ ok: false, error: "/seed is disabled when APP_ENV=prod" } satisfies ApiResult<never>, 403);
    }

    // Idempotent reset of demo-generated data only. Payers are seeded via
    // scripts/seed.sql (ON CONFLICT DO NOTHING) and are never touched here.
    // Order matters: children before parents to satisfy FK constraints.
    await deleteAll("outcomes");
    await deleteAll("appeals");
    await deleteAll("evidence");
    await deleteAll("denials");

    const payers = await selectAll<Payer>("payers");

    const counts = {
      payers: payers.length,
      denials: 0,
      evidence: 0,
      appeals: 0,
      outcomes: 0,
    };

    return jsonResponse({ ok: true, data: { counts } } satisfies ApiResult<SeedOutput>);
  } catch (err) {
    console.error("[/seed]", err);
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : "seed failed" } satisfies ApiResult<never>,
      500
    );
  }
}
