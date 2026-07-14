// Insforge REST API client for edge functions, using plain fetch() against
// the PostgREST-style /api/database/records/{table} endpoint.
//
// NOT using npm:@insforge/sdk: importing that package inside an edge function
// reproducibly breaks the Insforge build pipeline with "Event iterator
// validation failed" (confirmed on two separate projects — a function with
// zero imports deploys fine, the same function importing npm:@insforge/sdk
// does not). Raw fetch avoids the import entirely.

import { requireEnv } from "./env.ts";

type Filter = { field: string; value: unknown };

// Minimal fluent builder supporting only .eq(), since every caller in this
// codebase filters on a single equality condition.
class QueryBuilder {
  filter: Filter | null = null;
  eq(field: string, value: unknown): this {
    this.filter = { field, value };
    return this;
  }
}

function baseUrl(): string {
  return requireEnv("INSFORGE_PROJECT_URL").replace(/\/$/, "");
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    Authorization: `Bearer ${requireEnv("INSFORGE_API_KEY")}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

async function parseResponse<T>(res: Response, context: string): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${context}: HTTP ${res.status}: ${text}`);
  }
  return text ? (JSON.parse(text) as T) : (null as T);
}

export function query(): QueryBuilder {
  return new QueryBuilder();
}

export async function selectAll<T>(table: string, build?: (q: QueryBuilder) => QueryBuilder): Promise<T[]> {
  const q = build ? build(new QueryBuilder()) : new QueryBuilder();
  const params = new URLSearchParams();
  if (q.filter) params.set(q.filter.field, `eq.${q.filter.value}`);
  const url = `${baseUrl()}/api/database/records/${table}${params.toString() ? `?${params}` : ""}`;
  const res = await fetch(url, { headers: authHeaders() });
  return parseResponse<T[]>(res, `selectAll(${table})`);
}

export async function selectOne<T>(table: string, build: (q: QueryBuilder) => QueryBuilder): Promise<T | null> {
  const rows = await selectAll<T>(table, build);
  return rows[0] ?? null;
}

export async function insertOne<T>(table: string, values: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${baseUrl()}/api/database/records/${table}`, {
    method: "POST",
    headers: authHeaders({ Prefer: "return=representation" }),
    body: JSON.stringify([values]),
  });
  const rows = await parseResponse<T[]>(res, `insertOne(${table})`);
  return rows[0];
}

export async function updateWhere<T>(
  table: string,
  values: Record<string, unknown>,
  build: (q: QueryBuilder) => QueryBuilder
): Promise<T[]> {
  const q = build(new QueryBuilder());
  const params = new URLSearchParams();
  if (q.filter) params.set(q.filter.field, `eq.${q.filter.value}`);
  const res = await fetch(`${baseUrl()}/api/database/records/${table}?${params}`, {
    method: "PATCH",
    headers: authHeaders({ Prefer: "return=representation" }),
    body: JSON.stringify(values),
  });
  return parseResponse<T[]>(res, `updateWhere(${table})`);
}

export async function deleteAll(table: string): Promise<void> {
  // Insforge requires a filter on delete; every row's id is > 0, so this clears the table.
  const res = await fetch(`${baseUrl()}/api/database/records/${table}?id=gt.0`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok && res.status !== 204) {
    const text = await res.text().catch(() => "");
    throw new Error(`deleteAll(${table}): HTTP ${res.status}: ${text}`);
  }
}
