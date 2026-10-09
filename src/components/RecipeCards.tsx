import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Heart, Clock, Users, Trash2, CheckCheck, ShieldAlert, PlayCircle, Youtube, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useItems, supabase } from "@/lib/api";
import { fmtQty } from "@/lib/domain";
import type { GeneratedRecipe } from "@/lib/ai.functions";
import { findRecipeVideos, type RecipeVideo } from "@/lib/videos.functions";
import { startCookingVideo, checkCookingVideo, listMyVideos } from "@/lib/cooking-video.functions";
import { Sparkles } from "lucide-react";

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** Real YouTube results only. Falls back to a plain YouTube search link; never shows invented links. */
export function RecipeVideos({ dish }: { dish: string }) {
  const find = useServerFn(findRecipeVideos);
  const [state, setState] = useState<"idle" | "loading" | "done" | "fallback">("idle");
  const [videos, setVideos] = useState<RecipeVideo[]>([]); const [playing, setPlaying] = useState<string | null>(null);
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(dish + " recipe")}`;
  async function load() {
    setState("loading");
    try { const r = await find({ data: { dish } }); if (r.ok && r.videos.length) { setVideos(r.videos); setState("done"); } else setState("fallback"); }
    catch { setState("fallback"); }
  }
  const link = <a href={searchUrl} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="outline"><Youtube />Search on YouTube</Button></a>;
  return (
    <div className="mt-4 border-t pt-4">
      {state === "idle" && <Button size="sm" variant="outline" onClick={load}><PlayCircle />Show recipe videos</Button>}
      {state === "loading" && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Finding videos…</p>}
      {state === "fallback" && <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><span>Video results aren't available right now.</span>{link}</div>}
      {state === "done" && <div className="space-y-3">
        {playing && <div className="aspect-video overflow-hidden rounded-lg"><iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${playing}?autoplay=1`} title="Recipe video" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /></div>}
        <div className="grid gap-3 sm:grid-cols-3">{videos.map((v) => (
          <div key={v.videoId} className="overflow-hidden rounded-lg border bg-card">
            <button className="block w-full" onClick={() => setPlaying(v.videoId)} aria-label={`Play ${decode(v.title)}`}>{v.thumbnail && <img src={v.thumbnail} alt="" loading="lazy" className="aspect-video w-full object-cover" />}</button>
            <div className="p-2"><p className="line-clamp-2 text-xs font-medium">{decode(v.title)}</p><p className="mt-0.5 text-[11px] text-muted-foreground">by {decode(v.channel)}</p>
              <a className="text-[11px] text-primary underline" href={`https://www.youtube.com/watch?v=${v.videoId}`} target="_blank" rel="noopener noreferrer">Open on YouTube</a></div>
          </div>))}</div>
        {link}
      </div>}
    </div>
  );
}

/** Original AI-generated video . Never substitutes YouTube or images; only shows a video once the provider confirms success. */
export function AiCookingVideo({ r }: { r: GeneratedRecipe }) {
  const start = useServerFn(startCookingVideo); const check = useServerFn(checkCookingVideo);
  const [st, setSt] = useState<"idle" | "pending" | "done" | "failed" | "unconfigured">("idle");
  const [id, setId] = useState<string | null>(null); const [url, setUrl] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (st !== "pending" || !id) return;
    const t = setInterval(async () => { try { const x = await check({ data: { id } }); if (x.status !== "pending") { setSt(x.status); setUrl(x.url); setErr(x.error); } } catch { /* retry */ } }, 10000);
    return () => clearInterval(t);
  }, [st, id, check]);
  async function go(force = false) {
    setSt("pending"); setErr(null);
    try { const x = await start({ data: { dish: r.title, ingredients: r.ingredients.map((i) => i.name), steps: r.steps, force } }); setId(x.id); setUrl(x.url); setErr(x.error); setSt(x.status); }
    catch (e) { setSt("failed"); setErr((e as Error).message); }
  }
  return (
    <div className="mt-4 border-t pt-4">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-primary" />AI-generated cooking video</p>
      {st === "idle" && <div className="flex flex-wrap items-center gap-3"><Button size="sm" onClick={() => go()}><Sparkles />Generate video</Button><span className="text-xs text-muted-foreground">Takes 1–3 minutes and uses AI credits. You can find it later under "My videos".</span></div>}
      {st === "pending" && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Generating your video — keep reading the recipe, it will appear here.</p>}
      {st === "done" && url && <div><video src={url} controls playsInline className="aspect-video w-full rounded-lg bg-muted" /><p className="mt-1 text-[11px] text-muted-foreground">Original AI-generated video — illustrative, may not match every step exactly.</p></div>}
      {st === "unconfigured" && <p className="text-sm text-muted-foreground">{err}</p>}
      {st === "failed" && <div className="flex flex-wrap items-center gap-2 text-sm text-destructive"><span>Video couldn't be generated: {err}</span><Button size="sm" variant="outline" onClick={() => go(true)}>Try again</Button></div>}
    </div>
  );
}

export function RecipeCard({ r, onSave, onCook, onRemove, videos, onStart }: { r: GeneratedRecipe; onSave?: () => void; onCook: () => void; onRemove?: () => void; videos?: boolean; onStart?: () => void }) {
  return (
    <article className="surface p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0"><h3 className="font-display text-xl">{r.title}</h3><p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
          <p className="mt-2 flex gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1"><Clock className="h-3 w-3" />{r.minutes} min</span><span className="flex items-center gap-1"><Users className="h-3 w-3" />{r.servings} servings</span></p></div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {onSave && <Button size="sm" variant="outline" onClick={onSave}><Heart />Save</Button>}
          {onRemove && <Button size="sm" variant="ghost" onClick={onRemove} aria-label="Remove"><Trash2 /></Button>}
          {onStart && <Button size="sm" variant="outline" onClick={onStart}><PlayCircle />Cook step by step</Button>}
          <Button size="sm" onClick={onCook}><CheckCheck />I cooked this</Button>
        </div>
      </div>
      {r.uses_up.length > 0 && <p className="mt-3 text-sm"><span className="font-semibold text-primary">Helps use up:</span> {r.uses_up.join(", ")}</p>}
      <div className="mt-4 grid gap-5 md:grid-cols-[1fr_1.4fr]">
        <div><p className="text-sm font-semibold">Ingredients</p><ul className="mt-2 space-y-1 text-sm">{r.ingredients.map((i, k) => <li key={k} className="flex justify-between gap-2"><span className={i.inventory_item_id ? "font-medium" : "text-muted-foreground"}>{i.name}{i.inventory_item_id && " •"}</span><span className="text-right text-muted-foreground">{i.quantity}{!i.inventory_item_id && <span className="block text-[10px] italic">not in your inventory</span>}</span></li>)}</ul><p className="mt-1 text-[11px] text-muted-foreground">• from your inventory</p></div>
        <div><p className="text-sm font-semibold">Steps</p><ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm">{r.steps.map((s, k) => <li key={k}>{s}</li>)}</ol></div>
      </div>
      {videos && <AiCookingVideo r={r} />}
      {videos && <><p className="mt-4 text-sm font-semibold">YouTube Tutorials</p><RecipeVideos dish={r.title} /></>}
      {r.safety_note && <p className="mt-4 flex gap-1.5 text-xs text-warning-foreground"><ShieldAlert className="h-3.5 w-3.5 shrink-0" />{r.safety_note}</p>}
    </article>
  );
}

export function CookDialog({ recipe, onClose, onDone }: { recipe: GeneratedRecipe | null; onClose: () => void; onDone?: () => void | Promise<void> }) {
  const items = useItems(); const qc = useQueryClient();
  const linked = useMemo(() => (recipe?.ingredients ?? []).filter((i) => i.inventory_item_id).map((i) => ({ ing: i, item: (items.data ?? []).find((x) => x.id === i.inventory_item_id && x.status === "active") })).filter((x) => x.item), [recipe, items.data]);
  const [amt, setAmt] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  useEffect(() => { const a: Record<string, string> = {}; linked.forEach(({ ing, item }) => { a[item!.id] = ing.use_amount != null ? String(ing.use_amount) : ""; }); setAmt(a); }, [linked]);
  async function go() {
    setBusy(true);
    try {
      const lines = linked.map(({ item }) => ({ item: item!.id, qty: Number(amt[item!.id]) })).filter((l) => l.qty > 0);
      for (const { item } of linked) { const v = Number(amt[item!.id]); if (v > Number(item!.quantity)) throw new Error(`${item!.name}: only ${fmtQty(item!.quantity, item!.unit)} available`); }
      let n = 0;
      if (lines.length) { const { data, error } = await supabase.rpc("cook_recipe", { _title: recipe!.title, _lines: lines as never }); if (error) throw error; n = Number(data); }
      await qc.invalidateQueries();
      await onDone?.(); toast.success(n ? `Updated ${n} inventory item(s)` : "Nothing to update"); onClose();
    } catch (e) { toast.error((e as Error).message); await qc.invalidateQueries(); } finally { setBusy(false); }
  }
  return (
    <Dialog open={!!recipe} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Mark ingredients as used</DialogTitle><DialogDescription>Confirm how much of each inventory item you used for “{recipe?.title}”.</DialogDescription></DialogHeader>
        {linked.length === 0 ? <p className="text-sm text-muted-foreground">This recipe isn't linked to active inventory items.</p> : (
          <ul className="space-y-3">{linked.map(({ item }) => (
            <li key={item!.id} className="grid grid-cols-[1fr_110px] items-center gap-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{item!.name}</p><p className="text-xs text-muted-foreground">{fmtQty(item!.quantity, item!.unit)} available</p></div>
              <Input type="number" step="any" min={0} max={Number(item!.quantity)} aria-label={`Amount of ${item!.name} in ${item!.unit}`} value={amt[item!.id] ?? ""} placeholder={item!.unit} onChange={(e) => setAmt((a) => ({ ...a, [item!.id]: e.target.value }))} /></li>
          ))}</ul>
        )}
        <DialogFooter><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={go} disabled={busy || linked.length === 0}>Update inventory</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MyVideos() {
  const list = useServerFn(listMyVideos);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listMyVideos>> | null>(null);
  useEffect(() => { list().then(setRows).catch(() => setRows([])); }, [list]);
  if (!rows) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading your videos…</p>;
  if (!rows.length) return <p className="surface p-6 text-center text-sm text-muted-foreground">No AI videos yet. Generate a recipe and press "Generate video".</p>;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{rows.map((v) => (
      <article key={v.id} className="surface min-w-0 overflow-hidden">
        {v.url ? <video src={v.url} controls playsInline preload="metadata" className="aspect-video w-full bg-muted" /> : <div className="grid aspect-video place-items-center bg-muted px-4 text-center text-sm text-muted-foreground">{v.status === "pending" ? "Still generating — open the recipe again to check." : `Failed: ${v.error ?? "unknown error"}`}</div>}
        <div className="p-3"><p className="truncate font-semibold">{v.dish}</p><p className="text-xs text-muted-foreground">AI-generated cooking video · {new Date(v.created_at).toLocaleDateString()}</p></div>
      </article>))}</div>
  );
}
