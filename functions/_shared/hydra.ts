// Hydra DB client — memory + knowledge retrieval, REST transport
// (api.hydradb.com/<group>/<method>), one sub-tenant per payer.
//
// CLAUDE.md rules encoded here:
// - Never query across sub-tenants: every call takes an explicit subTenantId.
// - Ingestion is async: upload.knowledge must be polled via
//   upload.verify_processing until indexing_status === "completed" before
//   any recall query, or you get empty-results bugs at demo time.
// - Policies -> recall.full_recall(alpha=0.7, recency_bias=0.2, max_results=6)
// - Precedents -> recall.recall_preferences(max_results=4)
// - Outcomes are written back via upload.add_memory (the learning loop).

import { requireEnv } from "./env.ts";

const HYDRA_BASE_URL = "https://api.hydradb.com";

async function hydraCall<T>(group: string, method: string, body: Record<string, unknown>): Promise<T> {
  const apiKey = requireEnv("HYDRA_DB_API_KEY");
  const tenantId = requireEnv("HYDRA_TENANT_ID");

  const res = await fetch(`${HYDRA_BASE_URL}/${group}/${method}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ tenant_id: tenantId, ...body }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Hydra ${group}.${method} error ${res.status}: ${text}`);
  }

  return (await res.json()) as T;
}

export type HydraRecallHit = {
  title: string;
  url: string | null;
  snippet: string;
  score: number;
};

/** Policy retrieval — always scoped to one payer's sub-tenant. */
export async function recallPolicies(subTenantId: string, query: string): Promise<HydraRecallHit[]> {
  const res = await hydraCall<{ results: HydraRecallHit[] }>("recall", "full_recall", {
    sub_tenant_id: subTenantId,
    query,
    alpha: 0.7,
    recency_bias: 0.2,
    max_results: 6,
  });
  return res.results ?? [];
}

/** Past appeal precedents — always scoped to one payer's sub-tenant. */
export async function recallPrecedents(subTenantId: string, query: string): Promise<HydraRecallHit[]> {
  const res = await hydraCall<{ results: HydraRecallHit[] }>("recall", "recall_preferences", {
    sub_tenant_id: subTenantId,
    query,
    max_results: 4,
  });
  return res.results ?? [];
}

type VerifyProcessingResponse = { indexing_status: "pending" | "processing" | "completed" | "failed" };

/**
 * Ingest a document (policy PDF/text) into a payer sub-tenant and block until
 * indexing completes. Do not skip the poll — un-indexed docs silently return
 * empty recall results.
 */
export async function uploadKnowledge(
  subTenantId: string,
  doc: { title: string; content: string; url?: string },
  opts: { pollIntervalMs?: number; maxAttempts?: number } = {}
): Promise<void> {
  const { upload_id } = await hydraCall<{ upload_id: string }>("upload", "knowledge", {
    sub_tenant_id: subTenantId,
    upsert: true,
    title: doc.title,
    content: doc.content,
    url: doc.url ?? null,
  });

  const pollIntervalMs = opts.pollIntervalMs ?? 1500;
  const maxAttempts = opts.maxAttempts ?? 20;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const status = await hydraCall<VerifyProcessingResponse>("upload", "verify_processing", {
      sub_tenant_id: subTenantId,
      upload_id,
    });
    if (status.indexing_status === "completed") return;
    if (status.indexing_status === "failed") {
      throw new Error(`Hydra indexing failed for upload ${upload_id} (${doc.title})`);
    }
    await new Promise((r) => setTimeout(r, pollIntervalMs));
  }

  throw new Error(`Hydra indexing timed out for upload ${upload_id} (${doc.title})`);
}

/**
 * Write an appeal outcome back into the payer's sub-tenant memory. This is
 * the learning loop — DO NOT SKIP. Future /research and /score calls for the
 * same payer benefit from this via recall_preferences.
 */
export async function addOutcomeMemory(
  subTenantId: string,
  memory: {
    denialSummary: string;
    carcCode: string;
    appealSummary: string;
    result: "overturned" | "upheld" | "partial";
    notes?: string | null;
  }
): Promise<void> {
  const content = [
    `## Appeal outcome: ${memory.result.toUpperCase()}`,
    `CARC: ${memory.carcCode}`,
    "",
    `Denial: ${memory.denialSummary}`,
    `Appeal approach: ${memory.appealSummary}`,
    memory.notes ? `Notes: ${memory.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  await hydraCall("upload", "add_memory", {
    sub_tenant_id: subTenantId,
    upsert: true,
    content,
  });
}
