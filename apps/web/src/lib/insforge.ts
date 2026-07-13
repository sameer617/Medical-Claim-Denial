// Insforge SDK client — used for direct table reads (queue list, denial
// detail, evidence, appeal history) via the auto-generated data API.
// AI-pipeline actions (extract/research/score/draft/regenerate/outcome) go
// through lib/api.ts -> edge functions instead, never direct table writes,
// per CLAUDE.md's edge function contract table.

import { createClient } from "@insforge/sdk";

export const insforge = createClient({
  baseUrl: import.meta.env.VITE_INSFORGE_PROJECT_URL,
  anonKey: import.meta.env.VITE_INSFORGE_ANON_KEY,
});
