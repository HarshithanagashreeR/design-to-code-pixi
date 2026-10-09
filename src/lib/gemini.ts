// Server-only helper: calls Google Gemini directly with the user's own key (GOOGLE_API_KEY).
// Falls back to the Lovable AI Gateway when no Gemini key is configured.
import { AiUnavailableError, callResponses } from "./ai-gateway";

export const GEMINI_MODEL = "gemini-3.8-flash";
// Used once, after a short pause, when the main model is overloaded (503) or rate limited (429).
export const GEMINI_BACKUP_MODEL = "gemini-flash-lite-latest";

type Part = { type: string; text?: string; image_url?: string };
type Msg = { role: string; content: string | Part[] };

function toParts(c: string | Part[]) {
  if (typeof c === "string") return [{ text: c }];
  return c.map((p) => {
    if (p.type === "input_image" && p.image_url) {
      const m = /^data:([^;]+);base64,(.*)$/.exec(p.image_url);
      if (m) return { inlineData: { mimeType: m[1], data: m[2] } };
    }
    return { text: p.text ?? "" };
  });
}

export async function callAi(opts: {
  instructions: string;
  input: string | Msg[];
  schema?: { name: string; schema: Record<string, unknown> };
}): Promise<string> {
  const key = process.env["GOOGLE_API_KEY"];
  if (!key) return callResponses({ apiKey: process.env["LOVABLE_API_KEY"], ...opts, input: opts.input as never });

  const contents = typeof opts.input === "string"
    ? [{ role: "user", parts: [{ text: opts.input }] }]
    : opts.input.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: toParts(m.content) }));

  const body = JSON.stringify({
      systemInstruction: { parts: [{ text: opts.instructions }] },
      contents,
      ...(opts.schema ? { generationConfig: { responseMimeType: "application/json", responseJsonSchema: opts.schema.schema } } : {}),
    });
  const call = (model: string) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body,
  });
  let res = await call(GEMINI_MODEL);
  if (res.status === 503 || res.status === 429) {
    await new Promise((r) => setTimeout(r, 1500));
    res = await call(GEMINI_BACKUP_MODEL);
  }
  if (!res.ok || !res.body) {
    let msg = `Gemini request failed (${res.status})`;
    try { const j = (await res.json()) as { error?: { message?: string } }; msg = j.error?.message ?? msg; } catch { /* ignore */ }
    if (res.status === 503) msg = "Gemini is overloaded right now. Showing offline guidance instead.";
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
