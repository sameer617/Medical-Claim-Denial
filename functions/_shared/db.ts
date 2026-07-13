// Insforge SDK client for edge functions. Edge functions talk to Postgres
// through PostgREST via @insforge/sdk, not a raw driver — Insforge does not
// expose a direct Postgres connection string to edge function runtimes.
// Admin-only raw SQL stays on the MCP side (run-raw-sql) and in scripts/.

import { createClient } from "npm:@insforge/sdk";
import { requireEnv } from "./env.ts";

let client: ReturnType<typeof createClient> | null = null;

export function getClient() {
  if (!client) {
    client = createClient({
      baseUrl: requireEnv("INSFORGE_PROJECT_URL"),
      apiKey: requireEnv("INSFORGE_API_KEY"),
    });
  }
  return client;
}

function unwrap<T>(data: T | null, error: unknown, context: string): T {
  if (error) {
    throw new Error(`${context}: ${error instanceof Error ? error.message : JSON.stringify(error)}`);
  }
  if (data === null) {
    throw new Error(`${context}: no data returned`);
  }
  return data;
}

export async function selectAll<T>(table: string, build?: (q: any) => any): Promise<T[]> {
  let q = getClient().database.from(table).select("*");
  if (build) q = build(q);
  const { data, error } = await q;
  if (error) throw new Error(`selectAll(${table}): ${error instanceof Error ? error.message : JSON.stringify(error)}`);
  return (data as T[]) ?? [];
}

export async function selectOne<T>(table: string, build: (q: any) => any): Promise<T | null> {
  const q = build(getClient().database.from(table).select("*"));
  const { data, error } = await q.maybeSingle();
  if (error) throw new Error(`selectOne(${table}): ${error instanceof Error ? error.message : JSON.stringify(error)}`);
  return (data as T) ?? null;
}

export async function insertOne<T>(table: string, values: Record<string, unknown>): Promise<T> {
  const { data, error } = await getClient().database.from(table).insert([values]).select();
  const rows = unwrap(data, error, `insertOne(${table})`);
  return (rows as T[])[0];
}

export async function updateWhere<T>(
  table: string,
  values: Record<string, unknown>,
  build: (q: any) => any
): Promise<T[]> {
  const q = build(getClient().database.from(table).update(values));
  const { data, error } = await q.select();
  if (error) throw new Error(`updateWhere(${table}): ${error instanceof Error ? error.message : JSON.stringify(error)}`);
  return (data as T[]) ?? [];
}

export async function deleteAll(table: string): Promise<void> {
  // Insforge requires a filter on delete; ids are always > 0, so this clears every row.
  const { error } = await getClient().database.from(table).delete().gt("id", 0);
  if (error) throw new Error(`deleteAll(${table}): ${error instanceof Error ? error.message : JSON.stringify(error)}`);
}
