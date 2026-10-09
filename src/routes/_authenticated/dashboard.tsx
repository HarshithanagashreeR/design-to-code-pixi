import kitchenImg from "@/assets/kitchen-empty.jpg";
import { ScanBarcodeButton } from "@/components/BarcodeScanner";
import { createFileRoute, Link } from "@tanstack/react-router";
import { StartGuidedDemo } from "@/components/JudgeMode";
import { ScanFoodButton } from "@/components/FoodScanner";
import { DEMO_ENABLED } from "@/lib/flags";
import { EmptyState } from "@/components/AppShell";
import { ScanLine } from "lucide-react";
import { useMemo, useState } from "react";
import { Plus, AlertTriangle, Clock, Leaf, Wallet, Cloud, Package, ArrowRight, HandHeart } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, PieChart, Pie, Cell } from "recharts";
import { PageHeader, DemoBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ItemForm } from "@/components/ItemForm";
import { RolePicker } from "@/components/RolePicker";
import { RiskBadge } from "@/components/RiskBadge";
import { useItems, usePrefs, useConsumption, useDonations, useActivity, useUser, useClaims } from "@/lib/api";
import { rankItems, prefsWeights, fmtQty, urgencyBucket } from "@/lib/domain";
import { useMealPlan, localToday } from "@/lib/meal-plan";
import { useProfile } from "@/lib/api";
import { CalendarDays } from "lucide-react";
import { computeImpact, weeklySeries } from "@/lib/impact";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — WasteWise AI" }, { name: "description", content: "Your food-waste prevention overview." }, { property: "og:title", content: "Dashboard — WasteWise AI" }, { property: "og:description", content: "Your food-waste prevention overview." }] }),
  component: Dashboard,
});

function Stat({ icon: Icon, label, value, hint, tone = "primary" }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; hint?: string; tone?: "primary" | "warning" | "danger" }) {
  const t = tone === "danger" ? "bg-danger-soft text-destructive" : tone === "warning" ? "bg-warning-soft text-warning-foreground" : "bg-secondary text-primary";
  return (
    <div className="surface min-w-0 p-4">
      <div className="flex items-center justify-between gap-2"><p className="truncate text-sm text-muted-foreground">{label}</p><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md ${t}`}><Icon className="h-3.5 w-3.5" /></span></div>
      <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Dashboard() {
  const [open, setOpen] = useState(false);
  const items = useItems(); const prefs = usePrefs(); const cons = useConsumption(); const dons = useDonations(); const act = useActivity(); const user = useUser(); const claims = useClaims(); const plan = useMealPlan(); const profile = useProfile();
  const ranked = useMemo(() => rankItems(items.data ?? [], prefsWeights(prefs.data)), [items.data, prefs.data]);
  const impact = useMemo(() => computeImpact(cons.data ?? [], dons.data ?? [], user.data?.id, Number(prefs.data?.emission_factor ?? 2.5)), [cons.data, dons.data, user.data, prefs.data]);
  const weekly = useMemo(() => weeklySeries(cons.data ?? [], dons.data ?? [], user.data?.id, 6), [cons.data, dons.data, user.data]);
  const counts = { Urgent: 0, "Use Soon": 0, Fresh: 0, Expired: 0, Unknown: 0 } as Record<string, number>;
  ranked.forEach((r) => counts[r.risk.status]++);
  const pie = [
    { name: "Expired", value: counts.Expired, fill: "var(--chart-4)" }, { name: "Urgent", value: counts.Urgent, fill: "var(--chart-3)" },
    { name: "Use Soon", value: counts["Use Soon"], fill: "var(--chart-2)" }, { name: "Fresh", value: counts.Fresh + counts.Unknown, fill: "var(--chart-1)" },
  ].filter((p) => p.value > 0);
  const top3 = ranked.filter((r) => r.risk.status !== "Fresh").slice(0, 3);
  const hasDemo = (items.data ?? []).some((i) => i.is_demo);
  const loading = items.isLoading || cons.isLoading;

  const next = (plan.data ?? []).filter((r) => r.status === "planned" && r.plan_date >= localToday()).slice(0, 4);
  return (
    <div className="fade-up">
      <RolePicker />
      <PageHeader title={`${new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 17 ? "Good afternoon" : "Good evening"}${profile.data?.display_name ? `, ${profile.data.display_name.split(" ")[0]}` : ""}`} subtitle="Here's what needs attention in your kitchen today." actions={<><StartGuidedDemo /><ScanBarcodeButton /><ScanFoodButton variant="default" onManual={() => setOpen(true)} /></>} />
      {DEMO_ENABLED && hasDemo && <p className="mb-5 flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-foreground"><DemoBadge /> Your workspace includes demo items and history. Manage or clear them in Settings.</p>}

      {!loading && ranked.length === 0 && impact.total === 0 && <div className="mb-6"><EmptyState image={kitchenImg} icon={ScanLine} title="Your kitchen is empty — let's start" text="Scan your first item. Risk scores, recipes and your impact will appear here." action={<ScanFoodButton variant="default" onManual={() => setOpen(true)} />} /></div>}

      {ranked.length > 0 && <section className="mb-5 flex flex-col gap-4 rounded-2xl bg-deep-forest p-5 text-on-dark sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime">Recommended next action</p>
          <h2 className="mt-1.5 font-display text-2xl leading-tight text-on-dark sm:text-3xl">{top3[0] ? <>Use your <span className="italic text-lime">{top3[0].item.name}</span> first.</> : "Everything in your kitchen looks on track."}</h2>
          <p className="mt-1 text-sm text-on-dark-muted">{top3[0] ? `${top3[0].risk.status} · ${top3[0].risk.actionLabel} Based on its recorded date — not a spoilage test.` : "No items need urgent attention right now."}</p>
        </div>
        <Link to="/optimize" className="inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-xl bg-lime px-5 text-sm font-semibold text-deep-forest transition hover:brightness-105 sm:self-center">Optimize inventory <ArrowRight className="h-4 w-4" /></Link>
      </section>}

      {loading ? <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div> : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon={Package} label="In inventory" value={`${ranked.length}`} hint="Active items" />
          <Stat icon={AlertTriangle} label="Need attention" value={`${counts.Urgent + counts.Expired + counts["Use Soon"]}`} hint={`${counts.Expired} past date`} tone={counts.Urgent + counts.Expired ? "danger" : "warning"} />
          <Stat icon={Leaf} label="Food saved" value={`${impact.kgSaved.toFixed(1)} kg`} hint={`≈ ${impact.co2.toFixed(1)} kg CO₂e (estimate)`} />
          <Stat icon={Wallet} label="Money saved" value={`₹${impact.money.toFixed(0)}`} hint="From prices you entered" />
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="surface min-w-0 p-5">
          <div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="h-4 w-4 text-primary" />Upcoming meals</h2><Link to="/calendar" className="text-sm font-semibold text-primary">Meal Planner →</Link></div>
          {next.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No dishes planned. <Link to="/calendar" className="font-semibold text-primary">Create a plan</Link> from your food.</p> : (
            <ul className="mt-3 divide-y">{next.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 py-2.5"><div className="min-w-0"><p className="truncate text-sm font-semibold">{r.dish_name}</p><p className="truncate text-xs text-muted-foreground">{r.items_used.map((u) => u.name).join(", ")}</p></div><span className="shrink-0 text-xs font-medium capitalize text-muted-foreground">{r.plan_date === localToday() ? "Today" : new Date(r.plan_date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" })} · {r.meal_slot}</span></li>)}</ul>)}
        </section>
        <section className="surface min-w-0 p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Needs attention</h2><Link to="/optimize" className="text-sm font-semibold text-primary">Priority Queue →</Link></div>
          {top3.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Nothing at risk right now.</p> : (
            <ul className="mt-3 divide-y">
              {top3.map(({ item, risk }) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0"><p className="truncate text-sm font-semibold">{item.name} <span className="font-normal text-muted-foreground">· {fmtQty(item.quantity, item.unit)}</span></p><p className="truncate text-xs text-muted-foreground">{risk.actionLabel}</p></div>
                  <RiskBadge status={risk.status} score={risk.score} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {impact.total > 0 && <section className="surface mt-5 p-5">
        <h2 className="font-semibold">Weekly activity (kg)</h2>
        <div className="mt-3 h-48"><ResponsiveContainer><BarChart data={weekly}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} /><XAxis dataKey="label" fontSize={12} stroke="var(--muted-foreground)" /><YAxis fontSize={12} stroke="var(--muted-foreground)" /><Tooltip /><Bar dataKey="consumed" name="Used before expiry" stackId="a" fill="var(--chart-1)" /><Bar dataKey="donated" name="Donated" stackId="a" fill="var(--chart-2)" /><Bar dataKey="discarded" name="Discarded" fill="var(--chart-4)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
      </section>}
      <ItemForm open={open} onOpenChange={setOpen} />
    </div>
  );
}
