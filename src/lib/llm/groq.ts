import "server-only";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

export function isGroqConfigured(): boolean {
  const key = process.env.GROQ_API_KEY;
  return !!key && key !== "gsk_..." && !key.includes("...");
}

export function groqModel(): string {
  // Groq deprecated `llama-3.3-70b-versatile` in June 2026 (fully
  // decommissioned Aug 2026). Groq's own migration guidance points to Qwen
  // on the developer tier; keep the env var so this can be re-pointed
  // without a code change.
  return process.env.GROQ_MODEL ?? "qwen/qwen3.8-27b";
}

/**
 * Call Groq's OpenAI-compatible chat completions endpoint. Server-only. Throws
 * on failure so callers can decide how to degrade (insights are cached, so a
 * failure never blocks a page render).
 */
export async function groqChat(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number } = {},
): Promise<string> {
  if (!isGroqConfigured()) {
    throw new Error("GROQ_API_KEY is not configured");
  }
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: groqModel(),
      messages,
      temperature: opts.temperature ?? 0.4,
      max_tokens: opts.maxTokens ?? 400,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Groq ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Groq returned no content");
  return content.trim();
}
