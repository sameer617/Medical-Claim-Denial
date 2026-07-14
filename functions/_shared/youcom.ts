// You.com Web Search API client — live grounding for current payer policy.
// Always scopes include_domains per payer (otherwise results are SEO junk),
// and caches responses in Postgres by query hash so repeated demo runs don't
// burn search credits.

import { requireEnv } from "./env.ts";
import { selectOne, insertOne } from "./db.ts";

export const PAYER_DOMAINS: Record<string, string> = {
  aetna: "aetna.com",
  uhc: "uhcprovider.com",
  cigna: "cigna.com",
  bcbs: "bcbs.com",
  "cms-medicare": "cms.gov",
};

export type YouSearchHit = {
  title: string;
  url: string;
  snippet: string;
};

async function hashQuery(payerSlug: string, query: string): Promise<string> {
  const data = new TextEncoder().encode(`${payerSlug}::${query}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function searchPayerPolicy(payerSlug: string, query: string): Promise<YouSearchHit[]> {
  const domain = PAYER_DOMAINS[payerSlug];
  if (!domain) throw new Error(`No include_domain mapping for payer slug: ${payerSlug}`);

  const queryHash = await hashQuery(payerSlug, query);

  const cached = await selectOne<{ response_json: { hits: YouSearchHit[] } }>("youcom_cache", (q) =>
    q.eq("query_hash", queryHash)
  );
  if (cached) return cached.response_json.hits;

  const baseUrl = requireEnv("YOU_BASE_URL");
  const apiKey = requireEnv("YOU_API_KEY");

  const url = new URL(`${baseUrl}/search`);
  url.searchParams.set("query", query);
  url.searchParams.set("include_domains", domain);

  const res = await fetch(url.toString(), {
    headers: { "X-API-Key": apiKey },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`You.com search error ${res.status}: ${text}`);
  }

  const raw = await res.json();
  // You.com's actual shape: { results: { web: [{ url, title, description, snippets }] } }
  const webResults: Array<Record<string, unknown>> = raw.results?.web ?? [];
  const hits: YouSearchHit[] = webResults.map((h) => ({
    title: (h.title as string) ?? "",
    url: (h.url as string) ?? "",
    snippet: (h.description as string) ?? (Array.isArray(h.snippets) ? h.snippets[0] : "") ?? "",
  }));

  // Best-effort cache write; a duplicate-key race from a concurrent request
  // should not fail the search itself.
  try {
    await insertOne("youcom_cache", {
      query_hash: queryHash,
      payer_slug: payerSlug,
      query_text: query,
      response_json: { hits },
    });
  } catch (err) {
    console.error("[youcom] cache write failed", err);
  }

  return hits;
}
