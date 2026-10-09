// Server-side helper for Lovable AI Gateway (Responses API, streamed and collected).
// Only call from inside server function handlers; the API key is passed in by the caller.

export class AiUnavailableError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.status = status; }
}

export const AI_MODEL = "openai/gpt-6-astra";

type Input = string | Record<string, unknown>[];

export async function callResponses(opts: {
  apiKey: string | undefined;
  instructions: string;
  input: Input;
  schema?: { name: string; schema: Record<string, unknown> };
}): Promise<string> {
  if (!opts.apiKey) throw new AiUnavailableError("AI is not configured");
  const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": opts.apiKey, "X-Lovable-AIG-SDK": "fetch" },
    body: JSON.stringify({
      model: AI_MODEL,
      instructions: opts.instructions,
      input: opts.input,
      stream: true,
      store: false,
      reasoning: { effort: "low", summary: "auto" },
      include: ["reasoning.encrypted_content"],
      ...(opts.schema ? { text: { format: { type: "json_schema", name: opts.schema.name, schema: opts.schema.schema, strict: true } } } : {}),
    }),
  });
  if (!res.ok || !res.body) {
    let msg = `AI request failed (${res.status})`;
    try { const j = (await res.json()) as { error?: { message?: string }; message?: string }; msg = j.error?.message ?? j.message ?? msg; } catch { /* ignore */ }
    if (res.status === 402) msg = "AI credits are exhausted for this workspace.";
    if (res.status === 429) msg = "AI is busy right now (rate limited). Try again shortly.";
    throw new AiUnavailableError(msg, res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = ""; let text = ""; let finalText: string | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const ev = JSON.parse(payload) as { type?: string; delta?: string; text?: string; error?: { message?: string }; response?: { error?: { message?: string } } };
        if (ev.type === "response.output_text.delta" && ev.delta) text += ev.delta;
        else if (ev.type === "response.output_text.done" && typeof ev.text === "string") finalText = (finalText ?? "") + ev.text;
        else if (ev.type === "error" || ev.type === "response.failed") throw new AiUnavailableError(ev.error?.message ?? ev.response?.error?.message ?? "AI response failed");
      } catch (e) { if (e instanceof AiUnavailableError) throw e; }
    }
  }
  const out = (finalText ?? text).trim();
  if (!out) throw new AiUnavailableError("AI returned an empty response");
  return out;
}
