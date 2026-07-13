// Thin client for the Insforge Model Gateway (OpenAI-compatible).
// All LLM calls MUST go through here — never call Anthropic directly.
// Keeps credentials in one place and gives Insforge-side logging.

import { requireEnv } from "./env.ts";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

type ChatCompletionResponse = {
  choices: { message: { content: string } }[];
};

async function chatCompletion(
  messages: ChatMessage[],
  opts: { json?: boolean; temperature?: number } = {}
): Promise<string> {
  const baseUrl = requireEnv("LLM_BASE_URL");
  const model = requireEnv("LLM_MODEL");
  const apiKey = requireEnv("INSFORGE_API_KEY");

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: opts.temperature ?? 0.2,
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Model gateway error ${res.status}: ${text}`);
  }

  const data = (await res.json()) as ChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Model gateway returned no content");
  return content;
}

/**
 * Structured JSON call with one retry on parse failure, per CLAUDE.md rule #3.
 * The retry re-sends the original messages plus a corrective note asking for
 * valid JSON only — it does not silently swallow a second failure.
 */
export async function chatJson<T>(
  messages: ChatMessage[],
  opts: { temperature?: number } = {}
): Promise<T> {
  const first = await chatCompletion(messages, { json: true, temperature: opts.temperature });
  try {
    return JSON.parse(first) as T;
  } catch {
    const retryMessages: ChatMessage[] = [
      ...messages,
      { role: "assistant", content: first },
      {
        role: "user",
        content: "That was not valid JSON. Reply again with ONLY a single valid JSON object, no prose, no markdown fences.",
      },
    ];
    const second = await chatCompletion(retryMessages, { json: true, temperature: opts.temperature });
    return JSON.parse(second) as T; // let this throw if it fails again — caller catches at handler boundary
  }
}

export async function chatText(messages: ChatMessage[], opts: { temperature?: number } = {}): Promise<string> {
  return chatCompletion(messages, { temperature: opts.temperature });
}
