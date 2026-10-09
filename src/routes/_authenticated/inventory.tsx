import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Search, Pencil, Trash2, Utensils, Ban, HandHeart, ScanLine, Refrigerator, ChevronDown, Loader2 } from "lucide-react";
import { PageHeader, EmptyState, DemoBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ItemForm } from "@/components/ItemForm";
import { OutcomeDialog } from "@/components/OutcomeDialog";
import { RiskBadge, ScoreBar } from "@/components/RiskBadge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useItems, usePrefs, useDeleteItem, useSaveItem } from "@/lib/api";
import { assessRisk, prefsWeights, CATEGORIES, CATEGORY_LABEL, STORAGE, fmtQty, type FoodItem, type RiskStatus } from "@/lib/domain";
import { scanFoodImage } from "@/lib/ai.functions";

export const Route = createFileRoute("/_authenticated/inventory")({
  head: () => ({ meta: [{ title: "Smart Inventory — WasteWise AI" }, { name: "description", content: "Track food, expiry dates and waste risk." }, { property: "og:title", content: "Smart Inventory — WasteWise AI" }, { property: "og:description", content: "Track food, expiry dates and waste risk." }] }),
  component: Inventory,
});

const sel = "h-9 rounded-md border border-input bg-card px-2 text-sm";

function Inventory() {
  const items = useItems(); const prefs = usePrefs(); const del = useDeleteItem();
  const [q, setQ] = useState(""); const [cat, setCat] = useState("all"); const [store, setStore] = useState("all"); const [risk, setRisk] = useState("all");
  const [sort, setSort] = useState("risk"); const [group, setGroup] = useState("none"); const [showDone, setShowDone] = useState(false);
  const [edit, setEdit] = useState<FoodItem | null>(null); const [formOpen, setFormOpen] = useState(false);
  const [outcome, setOutcome] = useState<{ item: FoodItem; kind: "consumed" | "discarded" | "donated" } | null>(null);
  const [toDelete, setToDelete] = useState<FoodItem | null>(null); const [scanOpen, setScanOpen] = useState(false);
  const w = prefsWeights(prefs.data);

  const rows = useMemo(() => {
    const list = (items.data ?? []).filter((i) => (showDone ? true : i.status === "active"))
      .map((item) => ({ item, risk: assessRisk(item, w) }))
      .filter(({ item, risk: r }) => (!q || item.name.toLowerCase().includes(q.toLowerCase())) && (cat === "all" || item.category === cat) && (store === "all" || item.storage === store) && (risk === "all" || r.status === risk));
    list.sort((a, b) => sort === "risk" ? b.risk.score - a.risk.score : sort === "name" ? a.item.name.localeCompare(b.item.name) : (a.item.expiry_date ?? "9999").localeCompare(b.item.expiry_date ?? "9999"));
    return list;
  }, [items.data, q, cat, store, risk, sort, showDone, w]);

  const groups = useMemo(() => {
    if (group === "none") return [["All items", rows] as const];
    const m = new Map<string, typeof rows>();
    rows.forEach((r) => { const k = group === "category" ? CATEGORY_LABEL[r.item.category] : r.item.storage; m.set(k, [...(m.get(k) ?? []), r]); });
    return Array.from(m.entries());
  }, [rows, group]);

  return (
    <div className="fade-up">
      <PageHeader title="Smart Inventory" subtitle="Every item gets a transparent waste-risk score and a recommended action."
        actions={<><Button variant="outline" onClick={() => setScanOpen(true)}><ScanLine />Scan photo / receipt</Button><Button onClick={() => { setEdit(null); setFormOpen(true); }}><Plus />Add item</Button></>} />

      <div className="surface mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(5,auto)] lg:items-center">
        <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search inventory" placeholder="Search food…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select aria-label="Category" className={sel} value={cat} onChange={(e) => setCat(e.target.value)}><option value="all">All categories</option>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select>
        <select aria-label="Storage" className={sel} value={store} onChange={(e) => setStore(e.target.value)}><option value="all">All storage</option>{STORAGE.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <select aria-label="Risk level" className={sel} value={risk} onChange={(e) => setRisk(e.target.value)}><option value="all">All risk levels</option>{(["Expired", "Urgent", "Use Soon", "Fresh", "Unknown"] as RiskStatus[]).map((c) => <option key={c}>{c}</option>)}</select>
        <select aria-label="Sort" className={sel} value={sort} onChange={(e) => setSort(e.target.value)}><option value="risk">Sort: risk</option><option value="expiry">Sort: expiry</option><option value="name">Sort: name</option></select>
        <select aria-label="Group" className={sel} value={group} onChange={(e) => setGroup(e.target.value)}><option value="none">No grouping</option><option value="category">Group: category</option><option value="storage">Group: storage</option></select>
        <label className="flex items-center gap-2 text-sm text-muted-foreground sm:col-span-2 lg:col-span-6"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />Show consumed, donated & discarded items</label>
      </div>

      {items.isLoading ? <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
        : items.error ? <p className="text-destructive">Couldn't load inventory: {items.error.message}</p>
        : rows.length === 0 ? <EmptyState icon={Refrigerator} title={(items.data ?? []).length ? "No items match these filters" : "Your inventory is empty"} text="Add food manually or scan a photo to start tracking waste risk." action={<Button onClick={() => { setEdit(null); setFormOpen(true); }}><Plus />Add item</Button>} />
        : groups.map(([g, list]) => (
          <section key={g} className="mb-6">
            {group !== "none" && <h2 className="mb-2 text-sm font-bold capitalize text-muted-foreground">{g} · {list.length}</h2>}
            <ul className="space-y-3">
              {list.map(({ item, risk: r }) => <ItemRow key={item.id} item={item} r={r} onEdit={() => { setEdit(item); setFormOpen(true); }} onOutcome={(k) => setOutcome({ item, kind: k })} onDelete={() => setToDelete(item)} />)}
            </ul>
          </section>
        ))}

      <ItemForm open={formOpen} onOpenChange={setFormOpen} item={edit} />
      <OutcomeDialog item={outcome?.item ?? null} outcome={outcome?.kind ?? "consumed"} onClose={() => setOutcome(null)} />
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete {toDelete?.name}?</AlertDialogTitle><AlertDialogDescription>This removes the record entirely (it won't count as waste). To log waste, use “Discarded” instead.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={async () => { try { await del.mutateAsync(toDelete!.id); toast.success("Item deleted"); } catch (e) { toast.error((e as Error).message); } }}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ScanDialog open={scanOpen} onOpenChange={setScanOpen} onManual={() => { setScanOpen(false); setEdit(null); setFormOpen(true); }} />
    </div>
  );
}

function ItemRow({ item, r, onEdit, onOutcome, onDelete }: { item: FoodItem; r: ReturnType<typeof assessRisk>; onEdit: () => void; onOutcome: (k: "consumed" | "discarded" | "donated") => void; onDelete: () => void }) {
  const [why, setWhy] = useState(false);
  const active = item.status === "active";
  return (
    <li className="surface p-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-semibold">{item.name}</h3>
            {active ? <RiskBadge status={r.status} score={r.score} /> : <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-bold capitalize">{item.status}</span>}
            {item.is_demo && <DemoBadge />}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{fmtQty(item.quantity, item.unit)} · {CATEGORY_LABEL[item.category]} · <span className="capitalize">{item.storage}</span> · {item.expiry_date ? `Expires ${new Date(item.expiry_date + "T00:00").toLocaleDateString()}` : "No expiry recorded"}{item.price != null && ` · ₹${item.price}`}</p>
          {active && <div className="mt-3 max-w-md"><ScoreBar score={r.score} /></div>}
          {active && <p className="mt-2 text-sm"><span className="font-semibold">Recommended:</span> {r.actionLabel}</p>}
          {active && <button onClick={() => setWhy(!why)} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary" aria-expanded={why}>Why this score? <ChevronDown className={`h-3 w-3 transition ${why ? "rotate-180" : ""}`} /></button>}
          {why && (
            <div className="mt-2 rounded-lg bg-muted p-3 text-xs">
              <ul className="space-y-1">{r.factors.map((f) => <li key={f.label} className="flex justify-between gap-3"><span>{f.label}</span><span className="font-mono">{f.points > 0 ? "+" : ""}{f.points}</span></li>)}</ul>
              <p className="mt-2 text-muted-foreground">Confidence: {r.confidence}. Safety: {r.safety}</p>
              <p className="mt-1 text-muted-foreground">Scores reflect recorded dates and storage only — they don't detect spoilage.</p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 sm:justify-end">
          {active && <Button size="sm" variant="secondary" onClick={() => onOutcome("consumed")}><Utensils />Used</Button>}
          {active && r.donationEligible && <Button size="sm" variant="outline" asChild><Link to="/rescue" search={{ donate: item.id }}><HandHeart />Donate</Link></Button>}
          {active && <Button size="sm" variant="outline" onClick={() => onOutcome("donated")} title="Gave it away outside the app">Gave away</Button>}
          {active && <Button size="sm" variant="ghost" onClick={() => onOutcome("discarded")} aria-label="Mark discarded"><Ban /></Button>}
          <Button size="sm" variant="ghost" onClick={onEdit} aria-label="Edit"><Pencil /></Button>
          <Button size="sm" variant="ghost" onClick={onDelete} aria-label="Delete"><Trash2 /></Button>
        </div>
      </div>
    </li>
  );
}

type Cand = { name: string; category: string; quantity: number; unit: string; confidence: number; storage: string; keep: boolean };

// Typical shelf-life hints (days) by category & storage. General guidance only — never saved as an expiry date.
const SHELF: Record<string, Partial<Record<string, string>>> = {
  vegetables: { fridge: "3–7 days", counter: "2–5 days", freezer: "8–12 months" },
  fruits: { fridge: "5–14 days", counter: "2–5 days", freezer: "6–12 months" },
  dairy: { fridge: "3–7 days after opening", freezer: "1–3 months" },
  grains: { pantry: "6–12 months" },
  cooked: { fridge: "1–3 days", freezer: "1–2 months" },
  bakery: { counter: "2–4 days", fridge: "5–7 days", freezer: "2–3 months" },
  meat: { fridge: "1–2 days", freezer: "4–12 months" },
};
const shelfHint = (c: Cand) => SHELF[c.category]?.[c.storage];

function ScanDialog({ open, onOpenChange, onManual }: { open: boolean; onOpenChange: (o: boolean) => void; onManual: () => void }) {
  const scan = useServerFn(scanFoodImage); const save = useSaveItem();
  const [kind, setKind] = useState<"photo" | "receipt">("photo");
  const [busy, setBusy] = useState(false); const [cands, setCands] = useState<Cand[]>([]); const [err, setErr] = useState<string | null>(null);

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return toast.error("Please upload a PNG, JPEG or WebP image");
    if (f.size > 4 * 1024 * 1024) return toast.error("Image must be under 4 MB");
    setBusy(true); setErr(null); setCands([]);
    const dataUrl = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(f); });
    try {
      const out = await scan({ data: { dataUrl, kind } });
      if (!out.ok) setErr(out.error ?? "Recognition unavailable");
      else if (out.items.length === 0) setErr("No food items recognised.");
      setCands(out.items.map((i) => ({ ...i, storage: i.category === "grains" ? "pantry" : "fridge", keep: i.confidence >= 0.5 })));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function confirm() {
    const chosen = cands.filter((c) => c.keep && c.name.trim() && c.quantity > 0);
    if (!chosen.length) return toast.error("Select at least one item with a name and quantity above 0");
    try {
      for (const c of chosen) await save.mutateAsync({ values: { name: c.name.trim().slice(0, 80), category: c.category, quantity: c.quantity, unit: c.unit, storage: c.storage, initial_quantity: c.quantity, notes: "Added via image recognition — please add an expiry date" } });
      toast.success(`${chosen.length} item(s) added. Add expiry dates for accurate risk scores.`);
      onOpenChange(false); setCands([]);
    } catch (e) { toast.error((e as Error).message); }
  }
  const upd = (i: number, p: Partial<Cand>) => setCands((cs) => cs.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const sm = "h-8 rounded-md border bg-card px-1 text-sm";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>Scan a fridge, grocery or receipt photo</DialogTitle><DialogDescription>AI suggests items; only rows you tick are saved. Expiry dates are never guessed, and recognition is not a safety check.</DialogDescription></DialogHeader>
        <div className="flex gap-2">{(["photo", "receipt"] as const).map((k) => <Button key={k} size="sm" variant={kind === k ? "default" : "outline"} onClick={() => setKind(k)} className="capitalize">{k}</Button>)}</div>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-sm text-muted-foreground hover:bg-muted">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ScanLine className="h-5 w-5" />}{busy ? "Analysing…" : "Choose an image (PNG, JPEG, WebP · max 4 MB)"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} disabled={busy} />
        </label>
        {err && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-warning-soft p-3 text-sm text-warning-foreground"><span>{err} You can add items manually instead.</span><Button size="sm" variant="outline" onClick={onManual}><Plus />Add manually</Button></div>}
        {cands.length > 0 && <>
          <p className="text-xs"><span className="rounded-full bg-secondary px-2 py-0.5 font-semibold text-primary">Live AI</span> <span className="text-muted-foreground">Edit anything before saving.</span></p>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground"><th className="p-1">Save</th><th className="p-1">Item</th><th className="p-1">Category</th><th className="p-1">Qty</th><th className="p-1">Unit</th><th className="p-1">Storage</th><th className="p-1">Confidence</th></tr></thead>
            <tbody>{cands.map((c, i) => (
              <tr key={i} className="border-t align-top">
                <td className="p-1"><input type="checkbox" aria-label={`Save ${c.name}`} checked={c.keep} onChange={(e) => upd(i, { keep: e.target.checked })} /></td>
                <td className="p-1"><Input value={c.name} maxLength={80} onChange={(e) => upd(i, { name: e.target.value })} className="h-8 min-w-32" aria-label="Item name" />
                  {shelfHint(c) && <p className="mt-0.5 text-[11px] text-muted-foreground">Typical shelf life (not verified): {shelfHint(c)}</p>}</td>
                <td className="p-1"><select className={sm} value={c.category} onChange={(e) => upd(i, { category: e.target.value })} aria-label="Category">{Object.keys(CATEGORY_LABEL).map((k) => <option key={k} value={k}>{CATEGORY_LABEL[k as keyof typeof CATEGORY_LABEL]}</option>)}</select></td>
                <td className="p-1"><Input type="number" min="0" step="any" className="h-8 w-20" value={c.quantity} onChange={(e) => upd(i, { quantity: Number(e.target.value) })} aria-label="Quantity" /></td>
                <td className="p-1"><select className={sm} value={c.unit} onChange={(e) => upd(i, { unit: e.target.value })} aria-label="Unit">{["kg", "g", "l", "ml", "pcs", "servings", "pack"].map((u) => <option key={u}>{u}</option>)}</select></td>
                <td className="p-1"><select className={sm} value={c.storage} onChange={(e) => upd(i, { storage: e.target.value })} aria-label="Storage">{["fridge", "freezer", "pantry", "counter"].map((u) => <option key={u}>{u}</option>)}</select></td>
                <td className={`p-1 text-xs ${c.confidence < 0.7 ? "text-warning-foreground" : "text-muted-foreground"}`}>{Math.round(c.confidence * 100)}%{c.confidence < 0.7 && " · check"}</td>
              </tr>))}</tbody>
          </table></div>
        </>}
        <DialogFooter><Button variant="ghost" onClick={onManual}>Enter manually</Button><Button onClick={confirm} disabled={!cands.some((c) => c.keep) || save.isPending}>Save selected</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
