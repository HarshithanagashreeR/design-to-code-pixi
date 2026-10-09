import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Camera, ImagePlus, Loader2, ScanLine, X, RefreshCw, Trash2, AlertTriangle, ChefHat, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { scanFoodImage, generateRecipes, decideMeal, type ScanItem, type GeneratedRecipe, type MealDecision, type VisualStatus } from "@/lib/ai.functions";
import { RecipeCard, CookDialog, RecipeVideos } from "@/components/RecipeCards";
import { useQueryClient } from "@tanstack/react-query";
import { supabase, uid } from "@/lib/api";
import { useSaveItem } from "@/lib/api";
import { CATEGORY_LABEL, STORAGE, SUB_CATEGORY_LABEL } from "@/lib/domain";

const TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX = 5 * 1024 * 1024;
const UNITS = ["kg", "g", "l", "ml", "pcs", "servings", "pack"];
type Src = "label" | "calculated" | "estimated" | "manual" | "none";
const BADGE: Record<Src, { t: string; c: string }> = {
  label: { t: "Read from label", c: "bg-secondary text-primary" },
  calculated: { t: "Calculated from MFG date", c: "bg-secondary text-primary" },
  estimated: { t: "Typical estimate (not verified)", c: "bg-warning-soft text-warning-foreground" },
  manual: { t: "Entered by you", c: "bg-muted text-foreground" },
  none: { t: "Please enter", c: "bg-muted text-muted-foreground" },
};
const VISUAL: Record<VisualStatus, { t: string; c: string }> = {
  looks_fresh: { t: "Looks fresh", c: "bg-secondary text-primary" },
  showing_aging: { t: "Showing aging", c: "bg-warning-soft text-warning-foreground" },
  visible_spoilage: { t: "Visible spoilage", c: "bg-destructive text-destructive-foreground" },
  cannot_tell: { t: "Can't tell", c: "bg-muted text-muted-foreground" },
};
type Row = ScanItem & { storage: string; expiry: string; purchase: string; src: Src; keep: boolean; checked: boolean; origName: string; origCategory: string; discarded?: boolean };
const spoiled = (r: Row) => r.visual_condition.status === "visible_spoilage";

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

/** Draw a source (video frame or image) to a JPEG ≤1600px; zoom >1 crops the centre (for label close-ups). */
function toJpeg(src: CanvasImageSource, w: number, h: number, zoom = 1): string {
  const cw = w / zoom, ch = h / zoom, sx = (w - cw) / 2, sy = (h - ch) / 2;
  const scale = Math.min(1, 1600 / Math.max(cw, ch));
  const c = document.createElement("canvas"); c.width = Math.round(cw * scale); c.height = Math.round(ch * scale);
  c.getContext("2d")!.drawImage(src, sx, sy, cw, ch, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}
async function fileToJpeg(f: File, zoom = 1) {
  const url = URL.createObjectURL(f);
  try {
    const im = new Image(); im.src = url; await im.decode();
    return toJpeg(im, im.naturalWidth, im.naturalHeight, zoom);
  } finally { URL.revokeObjectURL(url); }
}
function validate(f: File) {
  if (!TYPES.includes(f.type)) { toast.error("Please use a JPG, PNG or WebP image"); return false; }
  if (f.size > MAX) { toast.error("Image must be under 5 MB"); return false; }
  return true;
}
function friendly(err: string) {
  if (/rate|quota|429/i.test(err)) return "The AI is rate limited right now. Try again in a minute, or enter items manually.";
  if (/overload|busy|503/i.test(err)) return "The AI is busy right now. Try again shortly, or enter items manually.";
  return `Couldn't analyse the photo (${err}).`;
}
function toRow(i: ScanItem): Row {
  const p = i.printed_date;
  const src: Src = p.found && p.value ? (p.calculated ? "calculated" : "label") : "none";
  return { ...i, storage: i.shelf_life_hint?.storage ?? (i.category === "grains" ? "pantry" : "fridge"), expiry: src === "none" ? "" : p.value!, purchase: today(), src, keep: i.confidence >= 0.4 && i.visual_condition.status !== "visible_spoilage", checked: false, origName: i.name, origCategory: i.category };
}
const lowConf = (r: Row) => r.confidence < 0.7 || ((r.src === "label" || r.src === "calculated") && r.printed_date.confidence < 0.7);
/** Both readings of an ambiguous numeric date, as ISO. */
function readings(raw: string): [string, string] | null {
  const m = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/.exec(raw); if (!m) return null;
  const y = m[3].length === 2 ? "20" + m[3] : m[3]; const p = (n: string) => n.padStart(2, "0");
  return [`${y}-${p(m[2])}-${p(m[1])}`, `${y}-${p(m[1])}-${p(m[2])}`];
}
const fmt = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export function ScanFoodButton({ onManual, variant = "outline", floating }: { onManual?: () => void; variant?: "outline" | "default"; floating?: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    {floating
      ? <button aria-label="Scan food" onClick={() => setOpen(true)} className="-mt-6 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-[var(--shadow-lift)] ring-4 ring-background transition-transform active:scale-95"><ScanLine className="h-6 w-6" /></button>
      : <Button variant={variant} onClick={() => setOpen(true)}><ScanLine />Scan Food</Button>}
    {open && createPortal(<FoodScanner onClose={() => setOpen(false)} onManual={() => { setOpen(false); onManual?.(); }} />, document.body)}
  </>;
}

function FoodScanner({ onClose, onManual }: { onClose: () => void; onManual: () => void }) {
  const scan = useServerFn(scanFoodImage); const save = useSaveItem();
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null);
  const [cam, setCam] = useState<"starting" | "on" | "denied">("starting");
  const [shots, setShots] = useState<string[]>([]);
  const [kind, setKind] = useState<"photo" | "receipt">("photo");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [rescan, setRescan] = useState<number | null>(null); const [zoom, setZoom] = useState(2);
  const fileRef = useRef<HTMLInputElement>(null);
  const showCamera = rows === null || rescan !== null;

  useEffect(() => {
    if (!showCamera) { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; return; }
    let cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia) { setCam("denied"); return; }
    setCam("starting");
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } }, audio: false })
      .then((s) => { if (cancelled) return s.getTracks().forEach((t) => t.stop()); stream.current = s; if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); } setCam("on"); })
      .catch(() => setCam("denied"));
    return () => { cancelled = true; stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  }, [showCamera]);

  async function addShot(dataUrl: string) {
    if (rescan !== null) return rescanWith(dataUrl);
    if (shots.length >= 4) return toast.error("Up to 4 photos per scan");
    setShots((s) => [...s, dataUrl]);
  }
  function capture() {
    const v = video.current; if (!v || !v.videoWidth) return;
    addShot(toJpeg(v, v.videoWidth, v.videoHeight, rescan !== null ? zoom : 1));
  }
  async function onFiles(list: FileList | null) {
    for (const f of Array.from(list ?? [])) { if (validate(f)) await addShot(await fileToJpeg(f, rescan !== null ? zoom : 1)); }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function analyse() {
    if (!shots.length) return toast.error("Take or upload at least one photo");
    setBusy(true); setErr(null);
    try {
      const out = await scan({ data: { images: shots, kind } });
      if (!out.ok) { setErr(friendly(out.error ?? "unavailable")); toast.error("Photo analysis unavailable"); return; }
      if (!out.items.length) { setErr("No food detected in this photo. Try a clearer, well-lit photo of the food itself."); return; }
      setRows(out.items.map(toRow));
    } catch (e) { setErr(friendly((e as Error).message)); toast.error("Photo analysis failed"); }
    finally { setBusy(false); }
  }
  async function rescanWith(dataUrl: string) {
    const i = rescan!; const r = rows![i];
    setBusy(true);
    try {
      const out = await scan({ data: { images: [dataUrl], kind: "photo", focus: r.name } });
      const hit = out.ok ? out.items[0] : undefined;
      if (!hit) { toast.error(out.ok ? "Couldn't read that label — try closer or enter the date" : friendly(out.error ?? "unavailable")); return; }
      const n = toRow({ ...r, visual_condition: r.visual_condition, printed_date: hit.printed_date, shelf_life_hint: hit.shelf_life_hint ?? r.shelf_life_hint });
      upd(i, { printed_date: n.printed_date, shelf_life_hint: n.shelf_life_hint, expiry: n.expiry, src: n.src, checked: false });
      toast.success(n.src === "none" ? "Label re-read — no clear date found" : "Date read from label — please check it");
      setRescan(null);
    } finally { setBusy(false); }
  }
  const [done, setDone] = useState<{ id: string; name: string; quantity: number; unit: string }[] | null>(null);
  const gen = useServerFn(generateRecipes);
  const [ideas, setIdeas] = useState<{ source: string; recipes: GeneratedRecipe[]; excluded: string[] } | null>(null);
  const [ideaBusy, setIdeaBusy] = useState(false); const [cook, setCook] = useState<GeneratedRecipe | null>(null);
  async function getIdeas() {
    setIdeaBusy(true);
    try {
      const r = await gen({ data: { itemIds: done!.map((d) => d.id), cuisine: "Indian", diet: "", allergies: [], minutes: 45, servings: 2 } });
      setIdeas({ source: r.source, recipes: r.recipes, excluded: r.excludedExpired });
      if (r.source !== "ai") toast.message("AI unavailable — showing curated recipes");
    } catch (e) { toast.error((e as Error).message); } finally { setIdeaBusy(false); }
  }
  async function saveRecipe(r: GeneratedRecipe) {
    const { error } = await supabase.from("saved_recipes").insert({ user_id: await uid(), title: r.title, data: r as never, source: ideas?.source === "ai" ? "ai" : "curated" });
    error ? toast.error(error.message) : toast.success("Recipe saved");
  }
  const upd = (i: number, p: Partial<Row>) => setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const qc = useQueryClient();
  const decideFn = useServerFn(decideMeal);
  const [decision, setDecision] = useState<{ source: string; d: MealDecision | null; excluded: string[] } | null>(null);
  const [decideBusy, setDecideBusy] = useState(false);
  async function decide() {
    setDecideBusy(true);
    try { const r = await decideFn({ data: { itemIds: done!.map((d) => d.id) } }); setDecision({ source: r.source, d: r.decision, excluded: r.excluded }); }
    catch (e) { toast.error((e as Error).message); } finally { setDecideBusy(false); }
  }
  const toRecipe = (d: MealDecision): GeneratedRecipe => ({
    title: d.recommended_dish, description: d.why.join(" "), minutes: d.cook_time, servings: d.servings, steps: d.steps, uses_up: d.uses_items.map((u) => u.name),
    safety_note: "Visual check and dates only — not a food-safety test.",
    ingredients: [...d.uses_items.map((u) => ({ name: u.name, quantity: u.use_amount ? `${u.use_amount} ${u.unit}` : "as needed", inventory_item_id: u.inventory_item_id, use_amount: u.use_amount || null })),
      ...d.extra_ingredients_needed.map((x) => ({ name: x, quantity: "", inventory_item_id: null, use_amount: null }))],
  });
  /** Store name/category edits so later scans learn, plus one detection record per item for the accuracy score. */
  async function recordLearning(list: Row[]) {
    const user_id = await uid();
    const corr = list.flatMap((r) => [
      ...(r.name.trim().toLowerCase() !== r.origName.toLowerCase() ? [{ user_id, detected_name: r.origName, corrected_name: r.name.trim(), field: "name" }] : []),
      ...(r.category !== r.origCategory ? [{ user_id, detected_name: r.origName, corrected_name: `${r.name.trim()} → category ${r.category}`, field: "category" }] : []),
    ]);
    const det = list.map((r) => ({ user_id, detected_name: r.origName, edited: r.name.trim().toLowerCase() !== r.origName.toLowerCase() || r.category !== r.origCategory }));
    await Promise.all([corr.length ? supabase.from("scan_corrections").insert(corr) : null, supabase.from("scan_detections").insert(det)]);
    qc.invalidateQueries({ queryKey: ["scan-accuracy"] });
  }
  async function discardSpoiled(i: number) {
    const r = rows![i];
    const { error } = await supabase.rpc("discard_spoiled_scan", { _name: r.name, _category: r.category, _qty: r.quantity, _unit: r.unit });
    if (error) return toast.error(error.message);
    upd(i, { discarded: true, keep: false }); toast.success(`${r.name} recorded as discarded`);
    qc.invalidateQueries();
  }

  async function addAll() {
    const chosen = rows!.filter((r) => r.keep && !spoiled(r));
    if (!chosen.length) return toast.error("Tick at least one item");
    for (const r of chosen) {
      if (!r.name.trim() || !(r.quantity > 0)) return toast.error(`Check the name and quantity of "${r.name || "an item"}"`);
      if (lowConf(r) && !r.checked) return toast.error(`Please confirm "${r.name}" — it was a low-confidence read`);
      if (r.expiry && !/^\d{4}-\d{2}-\d{2}$/.test(r.expiry)) return toast.error(`Invalid date for "${r.name}"`);
    }
    try {
      const saved: { id: string; name: string; quantity: number; unit: string }[] = [];
      for (const r of chosen) {
        const hasDate = Boolean(r.expiry);
        const row: any = await save.mutateAsync({ values: {
          name: r.name.trim().slice(0, 80), category: r.category, sub_category: (r as any).sub_category ?? "other", quantity: r.quantity, unit: r.unit, storage: r.storage, initial_quantity: r.quantity,
          purchase_date: r.purchase || today(), expiry_date: hasDate ? r.expiry : null,
          expiry_source: hasDate && r.src !== "none" ? r.src : "manual",
          scan_confidence: Math.round(r.confidence * 100) / 100, label_raw_text: r.printed_date.raw_text || null,
          notes: hasDate ? null : "Added by scan — no date confirmed",
          visual_condition: r.visual_condition.status, visual_observations: r.visual_condition.observations,
        } as any });
        saved.push({ id: row.id, name: row.name, quantity: Number(row.quantity), unit: row.unit });
      }
      await recordLearning(chosen);
      toast.success(`${chosen.length} item(s) added to inventory`); setDone(saved);
    } catch (e) { toast.error((e as Error).message); }
  }

  const sel = "h-8 rounded-md border bg-card px-1 text-sm";
  return (
    <div role="dialog" aria-modal="true" aria-label="Scan food" className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-background/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold">{done ? "What should I cook?" : rescan !== null ? `Re-scan label: ${rows![rescan].name}` : rows ? "Confirm items" : "Scan Food"}</h2>
          {rows && !done && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary">Live AI</span>}
          {err && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">Manual entry</span>}
        </div>
        <Button size="icon" variant="ghost" aria-label="Close scanner" onClick={rescan !== null ? () => setRescan(null) : onClose}><X /></Button>
      </header>

      <div className="mx-auto w-full max-w-5xl flex-1 p-4">
        {done && <div className="space-y-4">
          <div className="surface flex flex-wrap items-center gap-4 p-4">
            {shots[0] && <img src={shots[0]} alt="Your scan" className="h-24 w-24 rounded-lg object-cover" />}
            <div className="min-w-0 flex-1"><p className="font-semibold">Added to your inventory</p>
              <ul className="mt-1 text-sm text-muted-foreground">{done.map((d) => <li key={d.id}>{d.name} · {d.quantity} {d.unit}</li>)}</ul></div>
            {!decision && <Button onClick={decide} disabled={decideBusy}>{decideBusy ? <Loader2 className="animate-spin" /> : <ChefHat />}What should I cook?</Button>}
          </div>
          <p className="flex gap-2 rounded-lg bg-warning-soft p-3 text-xs text-warning-foreground"><AlertTriangle className="h-4 w-4 shrink-0" />Use only items that are within their dates and have been stored properly. Suggestions use dates and a visual check only — not a food-safety test.</p>
          {decision && (decision.d ? <div className="surface space-y-3 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${decision.source === "ai" ? "bg-secondary text-primary" : "bg-muted"}`}>{decision.source === "ai" ? "Live AI" : "Offline fallback"}</span>
              <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning-foreground">Cook {decision.d.cook_by}</span>
            </div>
            <h3 className="text-xl font-semibold">{decision.d.recommended_dish}</h3>
            <p className="text-sm text-muted-foreground">{decision.d.cook_time} min · {decision.d.servings} servings</p>
            <div><p className="text-sm font-medium">Why this dish</p><ul className="ml-5 list-disc text-sm">{decision.d.why.map((w, i) => <li key={i}>{w}</li>)}</ul></div>
            <div><p className="text-sm font-medium">Uses from your kitchen</p><ul className="text-sm">{decision.d.uses_items.map((u) => <li key={u.inventory_item_id}>{u.name}{u.use_amount > 0 ? ` · ${u.use_amount} ${u.unit}` : ""}</li>)}</ul></div>
            {decision.d.extra_ingredients_needed.length > 0 && <p className="text-sm"><span className="font-medium">Also needed:</span> {decision.d.extra_ingredients_needed.map((x) => `${x} (not in your inventory)`).join(", ")}</p>}
            <ol className="ml-5 list-decimal space-y-1 text-sm">{decision.d.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            {decision.d.alternatives.length > 0 && <p className="text-xs text-muted-foreground">Alternatives: {decision.d.alternatives.join(" · ")}</p>}
            {decision.excluded.length > 0 && <p className="text-xs text-muted-foreground">Left out (expired, spoiled or allergen): {decision.excluded.join(", ")}</p>}
            <div className="flex flex-wrap gap-2"><Button onClick={() => setCook(toRecipe(decision.d!))}><CheckCheck />Cook this</Button>{!ideas && <Button variant="outline" onClick={getIdeas} disabled={ideaBusy}>{ideaBusy && <Loader2 className="animate-spin" />}More ideas</Button>}</div>
            <RecipeVideos dish={decision.d.recommended_dish} />
          </div> : <p className="text-sm text-muted-foreground">No safe dish could be suggested for these items. Try the Recipe Assistant with more of your inventory.</p>)}
          {ideas && <>
            <p className="text-sm"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${ideas.source === "ai" ? "bg-secondary text-primary" : "bg-muted"}`}>{ideas.source === "ai" ? "Live AI" : "Offline fallback"}</span></p>
            {ideas.recipes.map((r, i) => <RecipeCard key={i} r={r} videos onSave={() => saveRecipe(r)} onCook={() => setCook(r)} />)}
          </>}
          <div className="flex justify-end"><Button variant="ghost" onClick={onClose}>Done</Button></div>
          <CookDialog recipe={cook} onClose={() => setCook(null)} />
        </div>}
        {!done && showCamera && <div className="space-y-3">
          {rows === null && <div className="flex gap-2">{(["photo", "receipt"] as const).map((k) => <Button key={k} size="sm" variant={kind === k ? "default" : "outline"} onClick={() => setKind(k)}>{k === "photo" ? "Food / label photo" : "Receipt"}</Button>)}</div>}
          <div className="relative overflow-hidden rounded-xl bg-foreground/90">
            {cam !== "denied" && <video ref={video} playsInline muted className="aspect-[3/4] max-h-[60vh] w-full object-cover sm:aspect-video" />}
            {rescan !== null && cam === "on" && <div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="rounded-lg border-2 border-card" style={{ width: `${100 / zoom}%`, height: `${100 / zoom}%` }} /></div>}
            {rescan === null && cam === "on" && <div aria-hidden className="pointer-events-none absolute inset-[10%] rounded-2xl border-2 border-dashed border-card/80"><span className="absolute -top-px left-1/2 -translate-x-1/2 -translate-y-full rounded-full bg-foreground/70 px-3 py-1 text-xs text-card">Fit your food inside the frame</span></div>}
            {cam === "starting" && <p className="absolute inset-0 grid place-items-center text-sm text-card">Starting camera…</p>}
            {cam === "denied" && <div className="grid aspect-video place-items-center p-6 text-center text-sm text-card"><p>Camera unavailable or permission denied. Upload photos instead.</p></div>}
          </div>
          {rescan !== null && <div className="flex items-center gap-2 text-sm"><span className="text-muted-foreground">Crop to centre:</span>{[1, 2, 3].map((z) => <Button key={z} size="sm" variant={zoom === z ? "default" : "outline"} onClick={() => setZoom(z)}>{z}×</Button>)}</div>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={capture} disabled={cam !== "on" || busy}><Camera />{rescan !== null ? "Capture label" : "Capture"}</Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={busy}><ImagePlus />Upload photo</Button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple={rescan === null} className="sr-only" onChange={(e) => onFiles(e.target.files)} />
            {rescan === null && <button type="button" className="self-center text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground" onClick={onManual}>Can't detect it? Add by name</button>}
          </div>
          {rescan === null && shots.length > 0 && <div className="flex flex-wrap gap-2">{shots.map((s, i) => (
            <div key={i} className="relative"><img src={s} alt={`Captured photo ${i + 1}`} className="h-20 w-20 rounded-lg object-cover" />
              <button aria-label={`Remove photo ${i + 1}`} onClick={() => setShots((x) => x.filter((_, j) => j !== i))} className="absolute -right-1 -top-1 rounded-full bg-card p-0.5 shadow"><Trash2 className="h-3 w-3" /></button></div>))}
            <p className="w-full text-xs text-muted-foreground">Tip: add a close-up of any label with a printed date. Up to 4 photos.</p></div>}
          {err && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-warning-soft p-3 text-sm text-warning-foreground"><span>{err} Your photos are kept, so you can try again.</span><button type="button" className="text-xs underline" onClick={onManual}>Can't detect it? Add by name</button></div>}
          {rescan === null && <Button className="w-full sm:w-auto" onClick={analyse} disabled={busy || !shots.length}>{busy ? <><Loader2 className="animate-spin" />Analysing…</> : <><ScanLine />Analyse {shots.length || ""} photo{shots.length === 1 ? "" : "s"}</>}</Button>}
          {rescan !== null && busy && <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Reading label…</p>}
        </div>}

        {!done && rows && rescan === null && <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Check each item. Nothing is saved until you press <b>Add to inventory</b>. Dates are only filled in when read from a label. <b>Visual check only, not a food-safety test.</b></p>
          {rows.map((r, i) => {
            const low = lowConf(r); const amb = r.printed_date.ambiguous ? readings(r.printed_date.raw_text) : null;
            return (
              <div key={i} className={`rounded-xl border p-3 ${low ? "border-warning bg-warning-soft/50" : "bg-card"}`}>
                <div className="grid gap-2 sm:grid-cols-[auto_2fr_1.2fr_80px_90px_1fr] sm:items-center">
                  <input type="checkbox" aria-label={`Add ${r.name}`} checked={r.keep} disabled={spoiled(r)} onChange={(e) => upd(i, { keep: e.target.checked })} />
                  <Input aria-label="Name" value={r.name} maxLength={80} onChange={(e) => upd(i, { name: e.target.value })} className="h-8" />
                  <select aria-label="Category" className={sel} value={r.category} onChange={(e) => upd(i, { category: e.target.value })}>{Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                  <select aria-label="Type" className={sel} value={(r as any).sub_category ?? "other"} onChange={(e) => upd(i, { sub_category: e.target.value } as any)}>{Object.entries(SUB_CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                  <Input aria-label="Quantity" type="number" min="0" step="any" className="h-8" value={r.quantity} onChange={(e) => upd(i, { quantity: Number(e.target.value) })} />
                  <select aria-label="Unit" className={sel} value={r.unit} onChange={(e) => upd(i, { unit: e.target.value })}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select>
                  <select aria-label="Storage" className={sel} value={r.storage} onChange={(e) => upd(i, { storage: e.target.value })}>{STORAGE.map((u) => <option key={u}>{u}</option>)}</select>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${VISUAL[r.visual_condition.status].c}`}>{VISUAL[r.visual_condition.status].t}</span>
                  {r.visual_condition.observations.length > 0 && <span className="text-muted-foreground">{r.visual_condition.observations.join(" · ")}</span>}
                  {r.alternatives.length > 0 && <span className="flex items-center gap-1 text-muted-foreground">Or is it:{r.alternatives.map((a) => <Button key={a} size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => upd(i, { name: a })}>{a}</Button>)}</span>}
                </div>
                {spoiled(r) && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-destructive/10 p-2 text-sm text-destructive">
                  <span className="flex items-center gap-1.5 font-semibold"><AlertTriangle className="h-4 w-4" />Visible spoilage detected. We recommend not eating this. Discard it.</span>
                  {r.discarded ? <span className="text-xs">Recorded as discarded</span> : <Button size="sm" variant="outline" onClick={() => discardSpoiled(i)}>Record as discarded</Button>}
                </div>}
                {!spoiled(r) && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <label className="flex items-center gap-1.5">Bought<Input aria-label={`Purchase date for ${r.name}`} type="date" className="h-8 w-40" value={r.purchase} onChange={(e) => upd(i, { purchase: e.target.value })} /></label>
                  <label className="flex items-center gap-1.5">Expiry<Input aria-label={`Expiry date for ${r.name}`} type="date" className="h-8 w-40" value={r.expiry} onChange={(e) => upd(i, { expiry: e.target.value, src: e.target.value ? "manual" : "none" })} /></label>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE[r.src].c}`}>{BADGE[r.src].t}</span>
                  <span className={`text-xs ${low ? "font-semibold text-warning-foreground" : "text-muted-foreground"}`}>Confidence {Math.round(r.confidence * 100)}%</span>
                  <Button size="sm" variant="ghost" onClick={() => { setZoom(2); setRescan(i); }}><RefreshCw />Re-scan label</Button>
                  {r.expiry && <Button size="sm" variant="ghost" onClick={() => upd(i, { expiry: "", src: "none" })}>Clear date</Button>}
                </div>}
                {r.printed_date.raw_text && <p className="mt-1 text-xs text-muted-foreground">Label text: “{r.printed_date.raw_text}”{r.src === "label" && " — Indian labels are usually DD/MM/YYYY; please confirm."}</p>}
                {amb && r.src === "none" && <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-warning-soft p-2 text-xs text-warning-foreground"><AlertTriangle className="h-3.5 w-3.5" />Ambiguous date “{r.printed_date.raw_text}”. Which is it?
                  {amb.map((v) => <Button key={v} size="sm" variant="outline" onClick={() => upd(i, { expiry: v, src: "label" })}>{fmt(v)}</Button>)}</div>}
                {r.src === "none" && !amb && r.shelf_life_hint && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  Typical shelf life, not verified: {r.shelf_life_hint.min_days}–{r.shelf_life_hint.max_days} days ({r.shelf_life_hint.storage}){r.shelf_life_hint.storage_tip ? ` — ${r.shelf_life_hint.storage_tip}` : ""}.
                  <Button size="sm" variant="outline" onClick={() => upd(i, { expiry: plusDays(r.shelf_life_hint!.min_days), src: "estimated" })}>Use as estimate</Button>
                  <span>Or leave blank to save with “No date”.</span></div>}
                {r.src === "estimated" && <p className="mt-1 text-xs text-warning-foreground">Estimated from typical shelf life — not read from the package. Saved as an estimate; risk scores show lower confidence.</p>}
                {low && r.keep && !spoiled(r) && <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-warning-foreground"><input type="checkbox" checked={r.checked} onChange={(e) => upd(i, { checked: e.target.checked })} />Low-confidence read — I've checked this item{r.src === "label" || r.src === "calculated" ? " and its date" : ""}</label>}
              </div>
            );
          })}
          <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t bg-background py-3">
            <Button variant="ghost" onClick={() => { setRows(null); }}>Back to photos</Button>
            <Button onClick={addAll} disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />}Add to inventory ({rows.filter((r) => r.keep && !spoiled(r)).length})</Button>
          </div>
        </div>}
      </div>
    </div>
  );
}
