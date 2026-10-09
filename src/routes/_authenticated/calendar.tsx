import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarDays, Download, Loader2, RefreshCw, Youtube, CheckCheck, SkipForward } from "lucide-react";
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
  head: () => ({ meta: [{ title: "Cooking Calendar — WasteWise AI" }, { name: "description", content: "A 7-day cooking plan that uses your most at-risk food first." }, { property: "og:title", content: "Cooking Calendar — WasteWise AI" }, { property: "og:description", content: "A 7-day cooking plan that uses your most at-risk food first." }] }),
  component: CalendarPage,
});

const SLOTS = ["breakfast", "lunch", "dinner"] as const;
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
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, i)), [today]);
  const rows = (plan.data ?? []).filter((r) => r.plan_date >= today);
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
      <PageHeader title="Cooking Calendar" subtitle="Seven days of meals that use your most at-risk food first."
        actions={<>
          {rows.length > 0 && <Button variant="outline" onClick={() => icsExport(rows)}><Download className="h-4 w-4" />Add to my calendar</Button>}
          <Button onClick={regenerate} disabled={busy || !hasItems}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{rows.length ? "Regenerate plan" : "Create my plan"}</Button>
        </>} />
      {source && <p className="mb-4 inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">{source === "ai" ? "Live AI" : "Offline fallback"}</p>}

      {plan.isLoading ? <div className="grid gap-3 lg:grid-cols-7">{days.map((d) => <Skeleton key={d} className="h-48 rounded-xl" />)}</div>
        : !hasItems && rows.length === 0 ? <EmptyState icon={CalendarDays} title="No plan yet" text="Scan your food to get a cooking plan." action={<ScanFoodButton variant="default" />} />
        : rows.length === 0 ? <EmptyState icon={CalendarDays} title="Ready when you are" text="Create a 7-day plan from the food you've scanned." action={<Button onClick={regenerate} disabled={busy}>Create my plan</Button>} />
        : (
          <div className="grid gap-3 lg:grid-cols-7">
            {days.map((d, i) => {
              const dayRows = rows.filter((r) => r.plan_date === d);
              const active = (items.data ?? []).filter((it) => it.status === "active");
              const expiring = active.filter((it) => it.expiry_date === d && (it as { visual_condition?: string | null }).visual_condition !== "visible_spoilage");
              const throwOut = i === 0 ? active.filter((it) => (it.expiry_date && it.expiry_date < d) || (it as { visual_condition?: string | null }).visual_condition === "visible_spoilage") : [];
              const dt = new Date(d + "T00:00:00");
              return (
                <section key={d} aria-label={dt.toDateString()} className="surface min-w-0 p-3" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData("text/plain"); if (id) moveTo(id, d); }}>
                  <h2 className="mb-2 flex items-baseline justify-between gap-2 text-sm font-semibold"><span>{i === 0 ? "Today" : dt.toLocaleDateString(undefined, { weekday: "short" })}</span><span className="tabular-nums text-xs text-muted-foreground">{dt.toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span></h2>
                  {(throwOut.length > 0 || expiring.length > 0) && (
                    <ul className="mb-2 space-y-1">
                      {throwOut.map((it) => <li key={it.id} className="rounded-md bg-danger-soft px-2 py-1 text-[11px] font-semibold text-destructive">🗑 Throw out: {it.name}</li>)}
                      {expiring.map((it) => <li key={it.id} className="rounded-md bg-warning-soft px-2 py-1 text-[11px] font-semibold text-warning-foreground">⏳ Shelf life ends: {it.name}</li>)}
                    </ul>
                  )}
                  {dayRows.length === 0 ? <p className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">Free</p> : (
                    <ul className="space-y-2">{SLOTS.flatMap((s) => dayRows.filter((r) => r.meal_slot === s)).map((r) => (
                      <li key={r.id}>
                        <button draggable={r.status === "planned"} onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)} onClick={() => setOpen(r)}
                          className={cn("w-full rounded-lg border-l-4 p-2.5 text-left transition hover:shadow-[var(--shadow-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", SLOT_STYLE[r.meal_slot], r.status !== "planned" && "opacity-60")}>
                          <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{r.meal_slot}{r.status !== "planned" && ` · ${r.status}`}</span>
                          <span className={cn("block text-sm font-semibold leading-snug", r.status === "skipped" && "line-through")}>{r.dish_name}</span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{r.items_used.map((u) => u.name).join(", ")}</span>
                        </button>
                      </li>
                    ))}</ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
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
                <Button onClick={() => startCook(open)}><CheckCheck className="h-4 w-4" />Mark cooked</Button>
              </> : <Button variant="outline" onClick={() => { update(open.id, { status: "planned" }); setOpen(null); }}>Move back to planned</Button>}
            </DialogFooter>
          </>}
        </DialogContent>
      </Dialog>
      <CookDialog recipe={cook?.recipe ?? null} onClose={() => setCook(null)} onDone={async () => { if (cook) await update(cook.row.id, { status: "cooked" }); }} />
    </div>
  );
}
