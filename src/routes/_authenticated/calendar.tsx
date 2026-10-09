import plannerImg from "@/assets/cook.jpg";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Fragment, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarDays, Download, Loader2, RefreshCw, Youtube, CheckCheck, SkipForward, ChevronLeft, ChevronRight, Plus, ShoppingCart, WandSparkles, ChefHat } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { ScanFoodButton } from "@/components/FoodScanner";
import { CookDialog } from "@/components/RecipeCards";
import { supabase, useItems } from "@/lib/api";
import { planWeek } from "@/lib/plan.functions";
import { useMealPlan, localToday, addDays, type MealRow } from "@/lib/meal-plan";
import { fmtQty } from "@/lib/domain";
import type { GeneratedRecipe } from "@/lib/ai.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({ meta: [{ title: "Meal Planner — WasteWise AI" }, { name: "description", content: "A 7-day cooking plan that uses your most at-risk food first." }, { property: "og:title", content: "Meal Planner — WasteWise AI" }, { property: "og:description", content: "A 7-day cooking plan that uses your most at-risk food first." }] }),
  component: CalendarPage,
});

const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
const fmtD = (d: string) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
const SLOT_STYLE: Record<string, string> = { breakfast: "border-l-warning bg-warning-soft/60", lunch: "border-l-primary bg-success-soft", dinner: "border-l-sage bg-secondary" };

function icsExport(rows: MealRow[]) {
  const t = { breakfast: "080000", lunch: "130000", dinner: "200000" };
  const esc = (s: string) => s.replace(/[\\,;]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
  const ev = rows.filter((r) => r.status === "planned").map((r) => {
    const d = r.plan_date.replace(/-/g, "");
    return ["BEGIN:VEVENT", `UID:${r.id}@wastewise`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`, `DTSTART:${d}T${t[r.meal_slot]}`, `DURATION:PT${r.recipe_json.minutes || 30}M`, `SUMMARY:${esc(`Cook ${r.dish_name}`)}`, `DESCRIPTION:${esc(`Uses: ${r.items_used.map((u) => u.name).join(", ")}. ${r.recipe_json.reason ?? ""}`)}`, "END:VEVENT"].join("\r\n");
  });
  const blob = new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//WasteWise AI//Cooking plan//EN", ...ev, "END:VCALENDAR"].join("\r\n")], { type: "text/calendar" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "wastewise-cooking-plan.ics"; a.click(); URL.revokeObjectURL(a.href);
}

function CalendarPage() {
  const plan = useMealPlan(); const items = useItems(); const qc = useQueryClient();
  const gen = useServerFn(planWeek); const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<MealRow | null>(null); const [cook, setCook] = useState<{ row: MealRow; recipe: GeneratedRecipe } | null>(null);
  const today = localToday();
  const [week, setWeek] = useState(0); const [day, setDay] = useState<string | null>(null);
  const weekDays = useMemo(() => { const dow = (new Date(today + "T00:00:00").getDay() + 6) % 7; const mon = addDays(today, week * 7 - dow); return Array.from({ length: 7 }, (_, i) => addDays(mon, i)); }, [today, week]);
  const allRows = plan.data ?? [];
  const rows = allRows.filter((r) => r.plan_date >= today);
  const active = (items.data ?? []).filter((i) => i.status === "active") as Array<NonNullable<typeof items.data>[number] & { visual_condition?: string | null }>;
  const needed = Array.from(new Set(rows.filter((r) => r.status === "planned").flatMap((r) => r.recipe_json.extra ?? []))).slice(0, 20);
  const source = rows[0]?.recipe_json?.source;
  const hasItems = (items.data ?? []).some((i) => i.status === "active");

  async function regenerate() {
    setBusy(true);
    try {
      const r = await gen({ data: { today } });
      await qc.invalidateQueries({ queryKey: ["meal-plan"] });
      toast.success(r.count ? `Planned ${r.count} meals${r.source === "curated" ? " (offline fallback)" : ""}` : "No dishes matched your food yet. Try scanning more items.");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function update(id: string, patch: { status?: "skipped" | "cooked" | "planned"; plan_date?: string }) {
    const { error } = await supabase.from("meal_plan").update(patch).eq("id", id);
    if (error) return toast.error(error.message);
    await qc.invalidateQueries({ queryKey: ["meal-plan"] });
  }
  async function moveTo(id: string, date: string) {
    const row = rows.find((r) => r.id === id); if (!row) return;
    const exp = row.items_used.map((u) => (items.data ?? []).find((i) => i.id === u.inventory_item_id)?.expiry_date).filter(Boolean) as string[];
    const limit = exp.sort()[0];
    if (limit && date > limit) return toast.error(`Can't move past ${limit} — an ingredient's recorded expiry date.`);
    await update(id, { plan_date: date }); toast.success("Rescheduled");
  }
  function startCook(row: MealRow) {
    setOpen(null);
    setCook({ row, recipe: { title: row.dish_name, description: "", minutes: row.recipe_json.minutes, servings: 2, steps: row.recipe_json.steps ?? [], uses_up: [], safety_note: "",
      ingredients: row.items_used.map((u) => ({ name: u.name, quantity: fmtQty(u.use_amount, u.unit), inventory_item_id: u.inventory_item_id, use_amount: u.use_amount })) } });
  }

  return (
    <div className="fade-up">
      <PageHeader eyebrow="This week" image={plannerImg} imageAlt="Home cooking in progress" title="Meal Planner" subtitle="Plan meals that use what you already have."
        actions={<>
          {rows.length > 0 && <Button variant="outline" onClick={() => icsExport(rows)}><Download className="h-4 w-4" />Add to my calendar</Button>}
          <Button onClick={regenerate} disabled={busy || !hasItems}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <WandSparkles className="h-4 w-4" />}{rows.length ? "Regenerate plan" : "Suggest a plan"}</Button>
        </>} />
      {source && <p className="mb-4 inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">{source === "ai" ? "Live AI" : "Offline fallback"}</p>}

      <div className="mb-5 flex flex-wrap items-center gap-2 sm:gap-4">
        <Button variant="outline" size="icon" className="rounded-full" aria-label="Previous week" onClick={() => setWeek((w) => w - 1)}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="min-w-0 flex-1 text-center sm:flex-none sm:min-w-44 font-medium tabular-nums">{fmtD(weekDays[0])} – {fmtD(weekDays[6])} {new Date(weekDays[6] + "T00:00:00").getFullYear()}</span>
        <Button variant="outline" size="icon" className="rounded-full" aria-label="Next week" onClick={() => setWeek((w) => w + 1)}><ChevronRight className="h-4 w-4" /></Button>
        {week !== 0 && <Button variant="ghost" size="sm" onClick={() => setWeek(0)}>This week</Button>}
      </div>
      {plan.isLoading ? <Skeleton className="h-[480px] rounded-2xl" /> : (
        <>
        <div className="lg:hidden">
          <div className="mb-3 grid grid-cols-7 gap-1">{weekDays.map((d) => <button key={d} onClick={() => setDay(d)} className={cn("min-w-0 rounded-lg border py-2 text-center text-xs", (day ?? today) === d ? "border-primary bg-primary text-primary-foreground" : d === today ? "bg-success-soft" : "bg-card")}><span className="block">{new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "narrow" })}</span><span className="block font-semibold">{new Date(d + "T00:00:00").getDate()}</span></button>)}</div>
          {(() => { const d = weekDays.includes(day ?? "") ? day! : weekDays.includes(today) ? today : weekDays[0];
            const exp = active.filter((it) => it.expiry_date === d && it.visual_condition !== "visible_spoilage");
            return <div className="space-y-3">
              {exp.map((it) => <p key={it.id} className="rounded-lg bg-warning-soft px-3 py-2 text-xs font-semibold text-warning-foreground">Shelf life ends: {it.name}</p>)}
              {SLOTS.map((s) => { const cell = allRows.filter((r) => r.plan_date === d && r.meal_slot === s);
                return <div key={s} className="surface p-3"><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{s}</p>
                  {cell.map((r) => <button key={r.id} onClick={() => setOpen(r)} className={cn("mb-1.5 w-full min-w-0 rounded-lg border-l-4 p-2.5 text-left", SLOT_STYLE[r.meal_slot], r.status !== "planned" && "opacity-60")}><span className="block text-sm font-semibold">{r.dish_name}</span><span className="block truncate text-xs text-muted-foreground">{r.status !== "planned" ? r.status : `${r.recipe_json.minutes ?? 30} min · ${r.items_used.map((u) => u.name).join(", ")}`}</span></button>)}
                  {cell.length === 0 && (d >= today ? <Link to="/recipes" className="flex h-9 items-center justify-center gap-1 rounded-lg border border-dashed text-sm text-muted-foreground"><Plus className="h-4 w-4" />Add a dish</Link> : <p className="text-sm text-muted-foreground">Nothing planned</p>)}
                </div>; })}
            </div>; })()}
        </div>
        <div className="hidden overflow-hidden rounded-2xl border bg-card shadow-[var(--shadow-soft)] lg:block">
          <div className="grid grid-cols-[84px_repeat(7,minmax(0,1fr))]">
            <div className="border-b" />
            {weekDays.map((d) => <div key={d} className={cn("border-b border-l py-3 text-center text-sm font-medium", d === today && "bg-success-soft text-primary")}>{new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" })} {new Date(d + "T00:00:00").getDate()}</div>)}
            <div className="border-b p-3 text-xs font-semibold text-muted-foreground">Shelf life</div>
            {weekDays.map((d) => {
              const exp = active.filter((it) => it.expiry_date === d && it.visual_condition !== "visible_spoilage");
              const out = d === today ? active.filter((it) => (it.expiry_date && it.expiry_date < d) || it.visual_condition === "visible_spoilage") : [];
              return <div key={d} className={cn("min-w-0 space-y-1 border-b border-l p-1", d === today && "bg-success-soft/40")}>
                {out.map((it) => <p key={it.id} className="truncate rounded bg-danger-soft px-1.5 py-0.5 text-[11px] font-semibold text-destructive" title={it.name}>Throw out: {it.name}</p>)}
                {exp.map((it) => <p key={it.id} className="truncate rounded bg-warning-soft px-1.5 py-0.5 text-[11px] font-semibold text-warning-foreground" title={it.name}>Ends: {it.name}</p>)}
              </div>;
            })}
            {SLOTS.map((s) => <Fragment key={s}>
              <div className="border-b p-2 text-xs font-medium capitalize xl:p-3 xl:text-sm">{s}</div>
              {weekDays.map((d) => {
                const cell = allRows.filter((r) => r.plan_date === d && r.meal_slot === s);
                return <div key={d} className={cn("min-h-24 min-w-0 space-y-1.5 border-b border-l p-1", d === today && "bg-success-soft/40")}
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData("text/plain"); if (id && d >= today) moveTo(id, d); }}>
                  {cell.map((r) => <button key={r.id} draggable={r.status === "planned"} onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)} onClick={() => setOpen(r)}
                    className={cn("w-full rounded-lg border-l-4 p-2 text-left transition hover:shadow-[var(--shadow-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", SLOT_STYLE[r.meal_slot], r.status !== "planned" && "opacity-60")}>
                    <span className={cn("block break-words text-xs font-semibold leading-snug line-clamp-3", r.status === "skipped" && "line-through")}>{r.dish_name}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{r.status !== "planned" ? r.status : r.items_used.map((u) => u.name).join(", ")}</span>
                  </button>)}
                  {cell.length === 0 && d >= today && <Link to="/recipes" aria-label={`Add ${s} on ${d}`} className="grid h-8 place-items-center rounded text-muted-foreground/60 hover:bg-muted hover:text-foreground"><Plus className="h-4 w-4" /></Link>}
                </div>;
              })}
            </Fragment>)}
          </div>
        </div>
        </>
      )}
      <section className="surface mt-6 p-5">
        <h2 className="flex items-center gap-2 font-semibold"><ShoppingCart className="h-4 w-4 text-primary" />Ingredients needed for upcoming meals</h2>
        {needed.length ? <ul className="mt-3 flex flex-wrap gap-2">{needed.map((n) => <li key={n} className="rounded-full bg-secondary px-3 py-1 text-sm">{n}</li>)}</ul>
          : <p className="mt-2 text-sm text-muted-foreground">{!hasItems && rows.length === 0 ? "Scan your food, then press Suggest a plan." : "Nothing missing — upcoming meals use what you already have (or have no ingredient list)."}</p>}
      </section>
      <p className="mt-6 text-xs text-muted-foreground">Plan based on typical shelf life and your recorded dates, not a food-safety test.</p>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {open && <>
            <DialogHeader><DialogTitle className="font-display text-2xl">{open.dish_name}</DialogTitle>
              <DialogDescription>{new Date(open.plan_date + "T00:00:00").toDateString()} · {open.meal_slot}{open.recipe_json.prepare_by && ` · prepare by ${open.recipe_json.prepare_by}`} · {open.recipe_json.minutes} min</DialogDescription></DialogHeader>
            {open.recipe_json.reason && <p className="rounded-lg bg-secondary px-3 py-2 text-sm">{open.recipe_json.reason}</p>}
            <div><h3 className="text-sm font-semibold">Uses from your kitchen</h3><ul className="mt-1 text-sm text-muted-foreground">{open.items_used.map((u) => <li key={u.inventory_item_id}>{u.name} — {fmtQty(u.use_amount, u.unit)}</li>)}</ul></div>
            {open.recipe_json.extra?.length > 0 && <div><h3 className="text-sm font-semibold">Also needed (not in your inventory)</h3><p className="text-sm text-muted-foreground">{open.recipe_json.extra.join(", ")}</p></div>}
            {open.recipe_json.steps?.length > 0 && <ol className="list-decimal space-y-1 pl-5 text-sm">{open.recipe_json.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
            <a className="inline-flex items-center gap-2 text-sm font-semibold text-primary" target="_blank" rel="noreferrer" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(open.dish_name + " recipe")}`}><Youtube className="h-4 w-4" />Search on YouTube</a>
            {open.status === "planned" && <label className="grid gap-1 text-sm"><span className="font-medium">Reschedule</span><Input type="date" min={today} defaultValue={open.plan_date} onChange={(e) => e.target.value && moveTo(open.id, e.target.value).then(() => setOpen(null))} /></label>}
            <DialogFooter className="gap-2">
              {open.status === "planned" ? <>
                <Button variant="ghost" onClick={() => { update(open.id, { status: "skipped" }); setOpen(null); }}><SkipForward className="h-4 w-4" />Skip</Button>
                <Button variant="outline" onClick={() => startCook(open)}><CheckCheck className="h-4 w-4" />Mark cooked</Button>
                <Button asChild><Link to="/recipes" search={{ plan: open.id }}><ChefHat className="h-4 w-4" />Start cooking</Link></Button>
              </> : <Button variant="outline" onClick={() => { update(open.id, { status: "planned" }); setOpen(null); }}>Move back to planned</Button>}
            </DialogFooter>
          </>}
        </DialogContent>
      </Dialog>
      <CookDialog recipe={cook?.recipe ?? null} onClose={() => setCook(null)} onDone={async () => { if (cook) await update(cook.row.id, { status: "cooked" }); }} />
    </div>
  );
}
