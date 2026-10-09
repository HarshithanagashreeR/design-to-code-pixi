import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ScanBarcode, Loader2, X, Package, Clock, ChefHat, Refrigerator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lookupBarcode, type BarcodeProduct } from "@/lib/barcode.functions";
import { generateRecipes, type GeneratedRecipe } from "@/lib/ai.functions";
import { RecipeCard, CookDialog } from "@/components/RecipeCards";
import { useSaveItem, supabase } from "@/lib/api";
import { localToday, addDays } from "@/lib/meal-plan";

export function ScanBarcodeButton({ variant = "outline" }: { variant?: "outline" | "default" }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button variant={variant} onClick={() => setOpen(true)}><ScanBarcode className="h-4 w-4" />Scan barcode</Button>
    {open && <BarcodeScanner onClose={() => setOpen(false)} />}
  </>;
}

function BarcodeScanner({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [camErr, setCamErr] = useState<string | null>(null);
  const [prod, setProd] = useState<BarcodeProduct | null>(null);
  const [expiry, setExpiry] = useState(""); const [printed, setPrinted] = useState(false);
  const [qty, setQty] = useState("1"); const [unit, setUnit] = useState("pack");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<{ source: string; recipes: GeneratedRecipe[] } | null>(null);
  const [cook, setCook] = useState<GeneratedRecipe | null>(null);
  const lookup = useServerFn(lookupBarcode); const gen = useServerFn(generateRecipes); const save = useSaveItem();

  async function find(c: string) {
    if (!/^\d{6,14}$/.test(c)) return toast.error("Enter the 6–14 digit number under the barcode");
    setBusy(true);
    try {
      const p = await lookup({ data: { code: c } });
      setProd(p); setCode(c);
      const days = p.shelf.unopened_days;
      setExpiry(days ? addDays(localToday(), days) : ""); setPrinted(false);
      if (p.qty && p.unit) { setQty(String(p.qty)); setUnit(p.unit); }
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  useEffect(() => {
    if (prod) return;
    let stop: (() => void) | undefined; let cancelled = false;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        const ctrl = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } } }, video.current!, (res) => {
          if (res && !cancelled) { cancelled = true; ctrl.stop(); find(res.getText().replace(/\D/g, "")); }
        });
        stop = () => ctrl.stop();
        if (cancelled) stop();
      } catch { setCamErr("Camera not available — type the barcode number instead."); }
    })();
    return () => { cancelled = true; stop?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prod]);

  async function add() {
    if (!prod) return;
    const q = Number(qty); if (!(q > 0)) return toast.error("Enter a quantity");
    try {
      const row = await save.mutateAsync({ values: {
        name: prod.brand ? `${prod.name} (${prod.brand})` : prod.name, category: prod.category, quantity: q, unit, storage: prod.shelf.storage,
        expiry_date: expiry || null, expiry_source: expiry ? (printed ? "label" : "estimated") : null, purchase_date: localToday(),
        label_raw_text: `barcode:${prod.code}`,
      } as never });
      setSavedId((row as { id: string }).id); toast.success("Added to your inventory");
    } catch (e) { toast.error((e as Error).message); }
  }
  async function getIdeas() {
    if (!savedId) return; setBusy(true);
    try { const r = await gen({ data: { itemIds: [savedId], cuisine: "Indian", diet: "", allergies: [], minutes: 45, servings: 2 } as never }); setIdeas(r as never); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function saveRecipe(r: GeneratedRecipe) {
    const { data: u } = await supabase.auth.getUser(); if (!u.user) return;
    const { error } = await supabase.from("saved_recipes").insert({ user_id: u.user.id, title: r.title, data: r as never, source: ideas?.source === "ai" ? "ai" : "curated" });
    error ? toast.error(error.message) : toast.success("Recipe saved");
  }

  const s = prod?.shelf;
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background" role="dialog" aria-label="Scan barcode">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-background/95 px-4 py-3 backdrop-blur">
        <h2 className="flex items-center gap-2 font-semibold"><ScanBarcode className="h-5 w-5 text-primary" />{prod ? "Product details" : "Scan barcode"}</h2>
        <Button size="icon" variant="ghost" aria-label="Close" onClick={onClose}><X className="h-5 w-5" /></Button>
      </div>
      <div className="mx-auto max-w-2xl space-y-5 p-4">
        {!prod && <>
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-foreground">
            <video ref={video} className="h-full w-full object-cover" muted playsInline />
            <div className="pointer-events-none absolute inset-x-10 top-1/2 h-28 -translate-y-1/2 rounded-xl border-2 border-primary-foreground/80" />
            {(busy || camErr) && <div className="absolute inset-0 grid place-items-center bg-foreground/70 p-6 text-center text-sm text-background">{busy ? <Loader2 className="h-6 w-6 animate-spin" /> : camErr}</div>}
          </div>
          <p className="text-center text-sm text-muted-foreground">Point your camera at the barcode on the pack.</p>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); find(code.trim()); }}>
            <Input inputMode="numeric" placeholder="Or type the barcode number, e.g. 8901058851427" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            <Button disabled={busy}>Look up</Button>
          </form>
        </>}

        {prod && s && <>
          <section className="surface flex gap-4 p-4">
            {prod.image ? <img src={prod.image} alt={prod.name} className="h-24 w-24 shrink-0 rounded-lg bg-muted object-contain" /> : <span className="grid h-24 w-24 shrink-0 place-items-center rounded-lg bg-muted"><Package className="h-8 w-8 text-muted-foreground" /></span>}
            <div className="min-w-0">
              <h3 className="text-lg font-semibold leading-snug">{prod.name}</h3>
              <p className="text-sm text-muted-foreground">{[prod.brand, prod.quantity_text, prod.category].filter(Boolean).join(" · ")}</p>
              <p className="mt-1 text-xs text-muted-foreground">Barcode {prod.code}{prod.nutriscore && ` · Nutri-Score ${prod.nutriscore.toUpperCase()}`}</p>
              {!prod.found && <p className="mt-2 text-sm text-warning-foreground">Not found in the open product database. Type the name below or try a photo scan.</p>}
            </div>
          </section>
          {!prod.found && <Input aria-label="Product name" value={prod.name === "Unknown product" ? "" : prod.name} placeholder="Product name" onChange={(e) => setProd({ ...prod, name: e.target.value })} />}
          {prod.allergens.length > 0 && <p className="text-sm"><span className="font-semibold">Allergens: </span>{prod.allergens.join(", ")}</p>}

          <section className="surface p-4">
            <h3 className="flex items-center gap-2 font-semibold"><Clock className="h-4 w-4 text-primary" />Shelf life <span className="ml-auto rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase">{s.source === "ai" ? "Live AI" : "Offline fallback"}</span></h3>
            <dl className="mt-3 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-muted p-2"><dt className="text-xs text-muted-foreground">Unopened</dt><dd className="font-semibold">{s.unopened_days ? `~${s.unopened_days} days` : "—"}</dd></div>
              <div className="rounded-lg bg-muted p-2"><dt className="text-xs text-muted-foreground">After opening</dt><dd className="font-semibold">{s.opened_days ? `~${s.opened_days} days` : "—"}</dd></div>
              <div className="rounded-lg bg-muted p-2"><dt className="text-xs text-muted-foreground">Store in</dt><dd className="flex items-center justify-center gap-1 font-semibold capitalize"><Refrigerator className="h-4 w-4" />{s.storage}</dd></div>
            </dl>
            {s.summary && <p className="mt-3 text-sm">{s.summary}</p>}
            {s.tips.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm text-muted-foreground">{s.tips.map((t) => <li key={t}>{t}</li>)}</ul>}
            <p className="mt-3 text-xs text-muted-foreground">Typical estimate, not verified. The date printed on the pack always wins.</p>
          </section>

          {!savedId ? <section className="surface grid gap-3 p-4 sm:grid-cols-3">
            <label className="grid gap-1 text-sm"><span className="font-medium">Quantity</span><Input type="number" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
            <label className="grid gap-1 text-sm"><span className="font-medium">Unit</span>
              <select className="h-9 rounded-md border bg-background px-2" value={unit} onChange={(e) => setUnit(e.target.value)}>{["pack", "pcs", "kg", "g", "l", "ml"].map((u) => <option key={u}>{u}</option>)}</select></label>
            <label className="grid gap-1 text-sm"><span className="font-medium">{printed ? "Printed expiry date" : "Expiry (estimated)"}</span><Input type="date" value={expiry} onChange={(e) => { setExpiry(e.target.value); setPrinted(true); }} /></label>
            <p className="text-xs text-muted-foreground sm:col-span-3">{printed ? "Saved as read from the label." : "Change this to the date printed on the pack if you can see it."}</p>
            <div className="flex gap-2 sm:col-span-3">
              <Button variant="ghost" onClick={() => { setProd(null); setCode(""); }}>Scan another</Button>
              <Button className="flex-1" disabled={save.isPending || !prod.name.trim() || prod.name === "Unknown product"} onClick={add}>{save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Add to inventory</Button>
            </div>
          </section> : !ideas && <Button className="w-full" size="lg" disabled={busy} onClick={getIdeas}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChefHat className="h-4 w-4" />}Get cooking ideas</Button>}

          {ideas && <section className="space-y-3">
            <h3 className="flex items-center gap-2 font-semibold">Cooking ideas <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase">{ideas.source === "ai" ? "Live AI" : "Offline fallback"}</span></h3>
            {ideas.recipes.length === 0 ? <p className="text-sm text-muted-foreground">No dishes matched yet — try adding more items.</p>
              : ideas.recipes.map((r, i) => <RecipeCard key={i} r={r} videos onSave={() => saveRecipe(r)} onCook={() => setCook(r)} />)}
            <p className="text-xs text-muted-foreground">Ideas are based on dates, not a spoilage check.</p>
            <Button variant="outline" className="w-full" onClick={() => { setProd(null); setSavedId(null); setIdeas(null); setCode(""); }}>Scan another product</Button>
          </section>}
        </>}
      </div>
      <CookDialog recipe={cook} onClose={() => setCook(null)} />
    </div>
  );
}
