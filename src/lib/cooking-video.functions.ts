import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Provider-independent adapter: swap the implementation without touching the UI. */
type VideoProvider = {
  name: string; model: string;
  configured: () => boolean;
  start: (prompt: string) => Promise<string>; // returns operation id
  poll: (op: string) => Promise<{ done: false } | { done: true; error?: string; download?: () => Promise<ArrayBuffer> }>;
};

const BASE = "https://generativelanguage.googleapis.com/v1beta";
function veo(): VideoProvider {
  const key = () => process.env["GOOGLE_API_KEY"] ?? "";
  const model = process.env["VEO_MODEL"] || "veo-3.1-fast-generate-preview";
  return {
    name: "veo", model, configured: () => !!key(),
    async start(prompt) {
      const r = await fetch(`${BASE}/models/${model}:predictLongRunning`, { method: "POST", headers: { "x-goog-api-key": key(), "Content-Type": "application/json" }, body: JSON.stringify({ instances: [{ prompt }], parameters: { aspectRatio: "16:9" } }) });
      const j = (await r.json()) as { name?: string; error?: { message?: string } };
      if (r.status === 429) throw new Error("Your Google API key has no video quota left (Veo needs a paid Google AI plan with billing on).");
      if (!r.ok || !j.name) throw new Error(j.error?.message ?? `Video provider error ${r.status}`);
      return j.name;
    },
    async poll(op) {
      const r = await fetch(`${BASE}/${op}`, { headers: { "x-goog-api-key": key() } });
      const j = (await r.json()) as { done?: boolean; error?: { message?: string }; response?: { generateVideoResponse?: { generatedSamples?: { video?: { uri?: string } }[]; raiMediaFilteredReasons?: string[] } } };
      if (!r.ok) return { done: true, error: j.error?.message ?? `Status ${r.status}` };
      if (!j.done) return { done: false };
      if (j.error) return { done: true, error: j.error.message ?? "Generation failed" };
      const g = j.response?.generateVideoResponse; const uri = g?.generatedSamples?.[0]?.video?.uri;
      if (!uri) return { done: true, error: g?.raiMediaFilteredReasons?.[0] ?? "The provider returned no video" };
      return { done: true, download: async () => { const v = await fetch(uri, { headers: { "x-goog-api-key": key() }, redirect: "follow" }); if (!v.ok) throw new Error(`Download failed ${v.status}`); return v.arrayBuffer(); } };
    },
  };
}

const GW = "https://ai.gateway.lovable.dev/v1/videos";
function lovableOmni(): VideoProvider {
  const key = () => process.env["LOVABLE_API_KEY"] ?? "";
  const model = "google/gemini-omni-1.1-flash";
  const h = () => ({ Authorization: `Bearer ${key()}`, "Content-Type": "application/json" });
  return {
    name: "lovable", model, configured: () => !!key(),
    async start(prompt) {
      const r = await fetch(GW, { method: "POST", headers: h(), body: JSON.stringify({ model, input: prompt, response_format: { type: "video", resolution: "720p", duration: "8s", aspect_ratio: "16:9" } }) });
      const j = (await r.json().catch(() => ({}))) as { id?: string; message?: string; error?: { message?: string } };
      if (r.status === 402) throw new Error("Out of AI credits — add credits to keep generating videos.");
      if (!r.ok || !j.id) throw new Error(j.message ?? j.error?.message ?? `Video service error ${r.status}`);
      return j.id;
    },
    async poll(id) {
      const r = await fetch(`${GW}/${encodeURIComponent(id)}`, { headers: h() });
      const j = (await r.json().catch(() => ({}))) as { status?: string; message?: string; error?: { message?: string } };
      if (!r.ok) return r.status === 429 || r.status >= 500 ? { done: false } : { done: true, error: j.message ?? `Status ${r.status}` };
      if (j.status === "failed") return { done: true, error: j.error?.message ?? "Generation failed" };
      if (j.status !== "completed") return { done: false };
      return { done: true, download: async () => { const v = await fetch(`${GW}/${encodeURIComponent(id)}/content`, { headers: { Authorization: `Bearer ${key()}` } }); if (!v.ok) throw new Error(`Download failed ${v.status}`); return v.arrayBuffer(); } };
    },
  };
}
/** Default: Lovable AI video. Set VIDEO_PROVIDER=veo to use your own Google key instead. */
const provider = (name?: string) => ((name ?? process.env["VIDEO_PROVIDER"]) === "veo" ? veo() : lovableOmni());

const keyOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function buildPrompt(d: { dish: string; ingredients: string[]; steps: string[] }) {
  return `A realistic, original 8-second home cooking video in a single continuous flow of Indian dish "${d.dish}". Natural kitchen lighting, close-up overhead and side shots, coherent continuous motion, hands preparing food. Scenes: 1) fresh ingredients laid out: ${d.ingredients.slice(0, 8).join(", ")}. 2) ${d.steps.slice(0, 3).join(" 3) ")}. 4) the finished ${d.dish} plated and steaming. No text overlays, no logos, no faces, no dialogue. Audio: gentle sizzling and soft kitchen ambience.`;
}

async function signed(path: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.storage.from("cooking-videos").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export const startCookingVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ dish: z.string().trim().min(2).max(100), ingredients: z.array(z.string().max(80)).max(30), steps: z.array(z.string().max(400)).max(20), force: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const p = provider();
    if (!p.configured()) return { status: "unconfigured" as const, id: null, url: null, error: "No video provider is set up." };
    const dk = keyOf(data.dish);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!data.force) {
      const { data: ex } = await context.supabase.from("ai_videos").select("id,status,storage_path,created_at").eq("dish_key", dk).in("status", ["done", "pending"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (ex?.status === "done" && ex.storage_path) return { status: "done" as const, id: ex.id, url: await signed(ex.storage_path), error: null };
      if (ex?.status === "pending" && Date.now() - new Date(ex.created_at).getTime() < 15 * 60_000) return { status: "pending" as const, id: ex.id, url: null, error: null };
    }
    const prompt = buildPrompt(data);
    try {
      const op = await p.start(prompt);
      const { data: row, error } = await supabaseAdmin.from("ai_videos").insert({ user_id: context.userId, dish_key: dk, dish: data.dish, prompt, provider: p.name, model: p.model, operation_name: op }).select("id").single();
      if (error) throw error;
      return { status: "pending" as const, id: row.id, url: null, error: null };
    } catch (e) {
      console.error("[veo start]", e);
      return { status: "failed" as const, id: null, url: null, error: (e as Error).message };
    }
  });

export const checkCookingVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase.from("ai_videos").select("*").eq("id", data.id).maybeSingle();
    if (!row) return { status: "failed" as const, url: null, error: "Not found" };
    if (row.status === "done" && row.storage_path) return { status: "done" as const, url: await signed(row.storage_path), error: null };
    if (row.status === "failed") return { status: "failed" as const, url: null, error: row.error };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      const r = await provider(row.provider === "veo" ? "veo" : "lovable").poll(row.operation_name!);
      if (!r.done) return { status: "pending" as const, url: null, error: null };
      if (r.error || !r.download) {
        await supabaseAdmin.from("ai_videos").update({ status: "failed", error: r.error ?? "Failed", updated_at: new Date().toISOString() }).eq("id", row.id);
        return { status: "failed" as const, url: null, error: r.error ?? "Failed" };
      }
      const buf = await r.download();
      const path = `${context.userId}/${row.id}.mp4`;
      const up = await supabaseAdmin.storage.from("cooking-videos").upload(path, buf, { contentType: "video/mp4", upsert: true });
      if (up.error) throw up.error;
      await supabaseAdmin.from("ai_videos").update({ status: "done", storage_path: path, updated_at: new Date().toISOString() }).eq("id", row.id);
      return { status: "done" as const, url: await signed(path), error: null };
    } catch (e) {
      console.error("[veo poll]", e);
      return { status: "pending" as const, url: null, error: (e as Error).message };
    }
  });

export const listMyVideos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("ai_videos").select("id,dish,status,storage_path,error,created_at").order("created_at", { ascending: false }).limit(30);
    return Promise.all((data ?? []).map(async (v) => ({ id: v.id, dish: v.dish, status: v.status, error: v.error, created_at: v.created_at, url: v.status === "done" && v.storage_path ? await signed(v.storage_path) : null })));
  });
