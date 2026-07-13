// Central env accessor. Throws loudly at call time (inside a try/catch at the
// handler boundary) rather than letting a missing var silently 500 deep in a
// call stack — see CLAUDE.md "Missing vars cause silent 500s in production".

export function requireEnv(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

export function optionalEnv(name: string, fallback = ""): string {
  return Deno.env.get(name) ?? fallback;
}
