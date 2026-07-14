// Thin client for OpenRouter (OpenAI-compatible chat completions).
// All LLM calls MUST go through here — never call Anthropic directly.
// Insforge's Model Gateway proxy (/model-gateway/v1) is gone; the current
// documented path is direct OpenRouter calls using the OPENROUTER_API_KEY
// Insforge provisions per project (see /api/ai/openrouter/api-key).

import { requireEnv } from "./env.ts";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

type ChatCompletionResponse = {
  choices: { message: { content: string } }[];
};

async function chatCompletion(
  messages: ChatMessage[],
  opts: { json?: boolean; temperature?: number } = {}
): Promise<string> {
  const model = requireEnv("LLM_MODEL");
  const apiKey = requireEnv("OPENROUTER_API_KEY");

  const res = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: opts.temperature ?? 0.2,
      max_tokens: 4096,
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`OpenRouter error ${res.status}: ${text}`);
  }

  const data = (await res.json()) as ChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenRouter returned no content");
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
