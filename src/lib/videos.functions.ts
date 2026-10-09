import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type RecipeVideo = { videoId: string; title: string; channel: string; thumbnail: string };
const TTL = 7 * 24 * 3600 * 1000;

/** Real YouTube search results only (YouTube Data API v3). Never fabricates IDs; returns ok:false so the UI shows a search link. */
export const findRecipeVideos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ dish: z.string().trim().min(2).max(100), language: z.string().max(30).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const q = `${data.dish} recipe${data.language ? " " + data.language : ""}`;
    const key = q.toLowerCase().replace(/\s+/g, " ").trim();
    const { data: cached } = await context.supabase.from("video_cache").select("results, fetched_at").eq("dish_key", key).maybeSingle();
    if (cached && Date.now() - new Date(cached.fetched_at).getTime() < TTL) return { ok: true as const, videos: cached.results as RecipeVideo[], cached: true, reason: null };

    const apiKey = process.env["YOUTUBE_API_KEY"];
    if (!apiKey) return { ok: false as const, videos: [] as RecipeVideo[], cached: false, reason: "missing_key" };
    try {
      const url = new URL("https://www.googleapis.com/youtube/v3/search");
      Object.entries({ part: "snippet", q, type: "video", videoEmbeddable: "true", safeSearch: "strict", maxResults: "3", key: apiKey }).forEach(([k, v]) => url.searchParams.set(k, v));
      const res = await fetch(url);
      if (!res.ok) return { ok: false as const, videos: [] as RecipeVideo[], cached: false, reason: res.status === 403 ? "quota" : `http_${res.status}` };
      const j = (await res.json()) as { items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; thumbnails?: { medium?: { url?: string }; default?: { url?: string } } } }[] };
      const videos: RecipeVideo[] = (j.items ?? [])
        .filter((i) => i.id?.videoId && /^[\w-]{11}$/.test(i.id.videoId))
        .map((i) => ({ videoId: i.id!.videoId!, title: i.snippet?.title ?? "", channel: i.snippet?.channelTitle ?? "", thumbnail: i.snippet?.thumbnails?.medium?.url ?? i.snippet?.thumbnails?.default?.url ?? "" }));
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("video_cache").upsert({ dish_key: key, results: videos as never, fetched_at: new Date().toISOString() });
      return { ok: true as const, videos, cached: false, reason: null };
    } catch (e) {
      console.error("[youtube]", e);
      return { ok: false as const, videos: [] as RecipeVideo[], cached: false, reason: "network" };
    }
  });
