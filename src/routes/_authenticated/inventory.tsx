import pantryImg from "@/assets/inventory-pantry.jpg";
import kitchenImg from "@/assets/kitchen-empty.jpg";
import { ScanBarcodeButton } from "@/components/BarcodeScanner";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Search, Pencil, Trash2, Utensils, Ban, HandHeart, ScanLine, Refrigerator, ChevronDown, Loader2, MoreHorizontal } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
import { urgencyBucket, URGENCY_LABEL, SUB_CATEGORIES, SUB_CATEGORY_LABEL } from "@/lib/domain";
import { assessRisk, prefsWeights, CATEGORIES, CATEGORY_LABEL, STORAGE, fmtQty, type FoodItem, type RiskStatus } from "@/lib/domain";
import { ScanFoodButton } from "@/components/FoodScanner";

export const Route = createFileRoute("/_authenticated/inventory")({
  head: () => ({ meta: [{ title: "Smart Inventory — WasteWise AI" }, { name: "description", content: "Track food, expiry dates and waste risk." }, { property: "og:title", content: "Smart Inventory — WasteWise AI" }, { property: "og:description", content: "Track food, expiry dates and waste risk." }] }),
  component: Inventory,
});

const GROUP_TONE: Record<string, string> = { Discard: "border-l-destructive text-destructive", "Cook today": "border-l-warning", "Cook in 2-3 days": "border-l-chart-3", "Keeps this week": "border-l-primary", "No date": "border-l-muted-foreground" };
const sel = "h-10 min-w-0 rounded-md border border-input bg-card px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Inventory() {
  const items = useItems(); const prefs = usePrefs(); const del = useDeleteItem();
  const [q, setQ] = useState(""); const [cat, setCat] = useState("all"); const [store, setStore] = useState("all"); const [risk, setRisk] = useState("all");
  const [sort, setSort] = useState("risk"); const [group, setGroup] = useState("urgency"); const [showDone, setShowDone] = useState(false);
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
    if (group === "urgency") (["discard", "today", "soon", "week", "nodate"] as const).forEach((k) => m.set(URGENCY_LABEL[k], []));
    if (group === "type") SUB_CATEGORIES.forEach((k) => m.set(SUB_CATEGORY_LABEL[k], []));
    rows.forEach((r) => { const k = group === "category" ? CATEGORY_LABEL[r.item.category] : group === "type" ? SUB_CATEGORY_LABEL[r.item.sub_category] ?? "Other" : group === "urgency" ? URGENCY_LABEL[urgencyBucket(r.item)] : r.item.storage; m.set(k, [...(m.get(k) ?? []), r]); });
    return Array.from(m.entries()).filter(([, l]) => l.length > 0);
  }, [rows, group]);

  return (
    <div className="fade-up">
      <PageHeader eyebrow="Your kitchen" image={pantryImg} imageAlt="Organised pantry shelf with lentils, spices and fresh vegetables" title="Smart Inventory" subtitle="Every item gets a transparent waste-risk score and a recommended action." />

      <div className="surface mb-5 space-y-3 p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search inventory" placeholder="Search food…" className="h-10 pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="flex flex-wrap gap-2"><ScanBarcodeButton /><ScanFoodButton variant="default" onManual={() => { setEdit(null); setFormOpen(true); }} /></div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <select aria-label="Category" className={sel} value={cat} onChange={(e) => setCat(e.target.value)}><option value="all">All categories</option>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select>
          <select aria-label="Storage" className={sel} value={store} onChange={(e) => setStore(e.target.value)}><option value="all">All storage</option>{STORAGE.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          <select aria-label="Risk level" className={sel} value={risk} onChange={(e) => setRisk(e.target.value)}><option value="all">All risk levels</option>{(["Expired", "Urgent", "Use Soon", "Fresh", "Unknown"] as RiskStatus[]).map((c) => <option key={c}>{c}</option>)}</select>
          <select aria-label="Sort" className={sel} value={sort} onChange={(e) => setSort(e.target.value)}><option value="risk">Sort: risk</option><option value="expiry">Sort: expiry</option><option value="name">Sort: name</option></select>
          <select aria-label="Group" className={sel} value={group} onChange={(e) => setGroup(e.target.value)}><option value="urgency">Group: urgency</option><option value="type">Group: type</option><option value="none">No grouping</option><option value="category">Group: category</option><option value="storage">Group: storage</option></select>
          <label className="col-span-2 flex items-center gap-2 text-sm text-muted-foreground sm:ml-auto"><input type="checkbox" className="h-4 w-4 accent-primary" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />Show finished items</label>
        </div>
      </div>

      {items.isLoading ? <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
        : items.error ? <p className="text-destructive">Couldn't load inventory: {items.error.message}</p>
        : rows.length === 0 ? <EmptyState image={(items.data ?? []).length ? undefined : kitchenImg} icon={Refrigerator} title={(items.data ?? []).length ? "No items match these filters" : "Your inventory is empty"} text="Scan a photo of your food to start tracking waste risk." action={(items.data ?? []).length ? undefined : <div className="flex flex-wrap justify-center gap-2"><ScanFoodButton variant="default" onManual={() => { setEdit(null); setFormOpen(true); }} /><button type="button" className="self-center text-xs text-muted-foreground underline" onClick={() => { setEdit(null); setFormOpen(true); }}>Can't detect it? Add by name</button></div>} />
        : groups.map(([g, list]) => (
          <section key={g} className="mb-5">
            {group !== "none" && <h2 className={`mb-3 flex items-center gap-2 border-l-4 pl-3 text-sm font-bold ${GROUP_TONE[g] ?? "border-l-sage"}`}>{g}<span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">{list.length}</span>{g === "Discard" && <span className="text-xs font-normal normal-case text-destructive">Expired or visibly spoiled — never scheduled</span>}</h2>}
            <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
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
        <div className="flex items-center gap-1.5 sm:justify-end">
          {active && <Button size="sm" variant="secondary" onClick={() => onOutcome("consumed")}><Utensils />Used</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="sm" variant="ghost" aria-label={`More actions for ${item.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {active && r.donationEligible && <DropdownMenuItem asChild><Link to="/rescue" search={{ donate: item.id }}><HandHeart />Donate via Rescue</Link></DropdownMenuItem>}
              {active && <DropdownMenuItem onSelect={() => onOutcome("donated")}><HandHeart />Gave away</DropdownMenuItem>}
              {active && <DropdownMenuItem onSelect={() => onOutcome("discarded")}><Ban />Mark discarded</DropdownMenuItem>}
              <DropdownMenuItem onSelect={onEdit}><Pencil />Edit</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive"><Trash2 />Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </li>
  );
}

