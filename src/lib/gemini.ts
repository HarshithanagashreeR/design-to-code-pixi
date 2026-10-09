// Server-only helper: calls Google Gemini directly with the user's own key (GOOGLE_API_KEY).
// Falls back to the Lovable AI Gateway when no Gemini key is configured.
import { AiUnavailableError, callResponses } from "./ai-gateway";

export const GEMINI_MODEL = "gemini-flash-latest";

type Msg = { role: string; content: string };

export async function callAi(opts: {
  instructions: string;
  input: string | Msg[];
  schema?: { name: string; schema: Record<string, unknown> };
}): Promise<string> {
  const key = process.env["GOOGLE_API_KEY"];
  if (!key) return callResponses({ apiKey: process.env["LOVABLE_API_KEY"], ...opts, input: opts.input as never });

  const contents = typeof opts.input === "string"
    ? [{ role: "user", parts: [{ text: opts.input }] }]
    : opts.input.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: opts.instructions }] },
      contents,
      ...(opts.schema ? { generationConfig: { responseMimeType: "application/json", responseJsonSchema: opts.schema.schema } } : {}),
    }),
  });
  if (!res.ok || !res.body) {
    let msg = `Gemini request failed (${res.status})`;
    try { const j = (await res.json()) as { error?: { message?: string } }; msg = j.error?.message ?? msg; } catch { /* ignore */ }
    if (res.status === 429) msg = "Gemini is rate limited or your quota is used up. Try again shortly.";
    if (res.status === 400 && /API key/i.test(msg)) msg = "Your Gemini API key was rejected. Check it in project secrets.";
    throw new AiUnavailableError(msg, res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = ""; let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      try {
        const ev = JSON.parse(line.slice(5).trim()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; promptFeedback?: { blockReason?: string } };
        if (ev.promptFeedback?.blockReason) throw new AiUnavailableError(`Gemini blocked the request (${ev.promptFeedback.blockReason})`);
        for (const p of ev.candidates?.[0]?.content?.parts ?? []) if (p.text) text += p.text;
      } catch (e) { if (e instanceof AiUnavailableError) throw e; }
    }
  }
  const out = text.trim();
  if (!out) throw new AiUnavailableError("Gemini returned an empty response");
  return out;
}
