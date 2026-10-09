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
    <div className="surface card-lift p-5">
      <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">{label}</p><span className={`grid h-8 w-8 place-items-center rounded-lg ${t}`}><Icon className="h-4 w-4" /></span></div>
      <p className="mt-3 text-2xl font-extrabold tracking-tight tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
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

  return (
    <div className="fade-up">
      <RolePicker />
      <PageHeader title={`${new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 17 ? "Good afternoon" : "Good evening"}${profile.data?.display_name ? `, ${profile.data.display_name.split(" ")[0]}` : ""}`} subtitle="Here's what needs attention in your kitchen today." actions={<><StartGuidedDemo /><ScanBarcodeButton /><ScanFoodButton variant="default" onManual={() => setOpen(true)} /></>} />
      {DEMO_ENABLED && hasDemo && <p className="mb-5 flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-foreground"><DemoBadge /> Your workspace includes demo items and history. Manage or clear them in Settings.</p>}

      {!loading && ranked.length === 0 && impact.total === 0 && <div className="mb-6"><EmptyState icon={ScanLine} title="Your kitchen is empty — let's start" text="Scan your first item with your camera. Risk scores, recipes and your impact will appear here as you go." action={<ScanFoodButton variant="default" onManual={() => setOpen(true)} />} /></div>}
      {ranked.length > 0 && <section className="relative mb-6 overflow-hidden rounded-3xl bg-forest-gradient p-6 text-primary-foreground shadow-[var(--shadow-lift)] sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-lime/25 blur-3xl" />
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">Let's save what matters today</p>
        <h2 className="mt-2 max-w-2xl font-display text-3xl leading-tight sm:text-4xl">{top3[0] ? <>Use your <span className="italic text-lime">{top3[0].item.name}</span> first.</> : "Everything in your kitchen looks on track."}</h2>
        <p className="mt-2 max-w-xl text-sm text-primary-foreground/80">{top3[0] ? `${top3[0].risk.status} · based on its recorded date — not a spoilage test.` : "No items need urgent attention right now."}</p>
        <Link to="/optimize" className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-lime px-5 text-sm font-semibold text-forest transition hover:brightness-105 active:scale-[0.98]">Optimize my inventory →</Link>
      </section>}
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="surface p-5">
          <div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="h-4 w-4 text-primary" />Today's cooking plan</h2><Link to="/calendar" className="text-sm font-semibold text-primary">Calendar →</Link></div>
          {(() => { const next = (plan.data ?? []).filter((r) => r.status === "planned" && r.plan_date >= localToday()).slice(0, 3);
            return next.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No dishes planned. <Link to="/calendar" className="font-semibold text-primary">Create a plan</Link> from your food.</p> : (
              <ul className="mt-3 space-y-2">{next.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg border-l-4 border-l-primary bg-secondary/60 px-3 py-2"><div className="min-w-0"><p className="truncate text-sm font-semibold">{r.dish_name}</p><p className="truncate text-xs text-muted-foreground">{r.items_used.map((u) => u.name).join(", ")}</p></div><span className="shrink-0 text-xs font-medium capitalize text-muted-foreground">{r.plan_date === localToday() ? "Today" : new Date(r.plan_date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" })} · {r.meal_slot}</span></li>)}</ul>); })()}
        </section>
        <section className="surface grid min-w-0 grid-cols-3 gap-2 p-3 sm:p-5" aria-label="Urgency">
          {([["today", "Cook today", "border-l-warning"], ["soon", "2-3 days", "border-l-chart-3"], ["week", "Keeps", "border-l-primary"]] as const).map(([k, l, c]) => (
            <Link key={k} to="/inventory" className={`rounded-lg border-l-4 bg-muted/60 p-3 transition-colors hover:bg-muted ${c}`}><p className="text-2xl font-extrabold tabular-nums">{(items.data ?? []).filter((i) => i.status === "active" && urgencyBucket(i) === k).length}</p><p className="text-xs text-muted-foreground">{l}</p></Link>
          ))}
        </section>
      </div>
      {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Stat icon={Package} label="Active inventory" value={`${ranked.length} items`} hint={`${ranked.reduce((s, r) => s + Number(r.item.quantity), 0).toFixed(0)} units across all items`} />
          <Stat icon={AlertTriangle} label="High risk" value={`${counts.Urgent + counts.Expired}`} hint={`${counts.Expired} past expiry date`} tone="danger" />
          <Stat icon={Clock} label="Use soon" value={`${counts["Use Soon"]}`} hint="Plan into the next 2–3 days" tone="warning" />
          <Stat icon={Leaf} label="Food saved (measured)" value={`${impact.kgSaved.toFixed(1)} kg`} hint={`${impact.total} recorded events`} />
          <Stat icon={Wallet} label="Money saved" value={`₹${impact.money.toFixed(0)}`} hint="From prices you entered" />
          <Stat icon={Cloud} label="Emissions avoided (estimate)" value={`${impact.co2.toFixed(1)} kg CO₂e`} hint={`kg saved × ${Number(prefs.data?.emission_factor ?? 2.5)} factor`} />
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="surface p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Urgent actions</h2><Link to="/optimize" className="text-sm font-semibold text-primary">Full plan →</Link></div>
          {top3.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">Nothing at risk. 🎉</p> : (
            <ol className="mt-4 space-y-3">
              {top3.map(({ item, risk }, i) => (
                <li key={item.id} className="flex items-start gap-3 rounded-lg border p-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{item.name}</p><span className="text-xs text-muted-foreground">{fmtQty(item.quantity, item.unit)}</span><RiskBadge status={risk.status} score={risk.score} /></div>
                    <p className="mt-1 text-sm">{risk.actionLabel}</p>
                    <p className="text-xs text-muted-foreground">{risk.factors[0]?.label}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="surface p-5">
          <h2 className="font-semibold">Waste-risk overview</h2>
          {pie.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">Add items to see your risk mix.</p> : (
            <div className="flex items-center gap-4">
              <div className="h-44 w-44 shrink-0"><ResponsiveContainer><PieChart><Pie data={pie} dataKey="value" innerRadius={45} outerRadius={70} paddingAngle={2}>{pie.map((p) => <Cell key={p.name} fill={p.fill} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>
              <ul className="space-y-2 text-sm">{pie.map((p) => <li key={p.name} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: p.fill }} />{p.name}<span className="font-semibold">{p.value}</span></li>)}</ul>
            </div>
          )}
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="surface p-5">
          <h2 className="font-semibold">Weekly activity (kg)</h2>
          <div className="mt-4 h-56">{impact.total === 0 ? <div className="grid h-full place-items-center rounded-lg border border-dashed text-sm text-muted-foreground">No data yet</div> : <ResponsiveContainer><BarChart data={weekly}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} /><XAxis dataKey="label" fontSize={12} stroke="var(--muted-foreground)" /><YAxis fontSize={12} stroke="var(--muted-foreground)" /><Tooltip /><Bar dataKey="consumed" name="Used before expiry" stackId="a" fill="var(--chart-1)" radius={[0, 0, 0, 0]} /><Bar dataKey="donated" name="Donated" stackId="a" fill="var(--chart-2)" /><Bar dataKey="discarded" name="Discarded" fill="var(--chart-4)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>}</div>
        </section>
        <section className="surface p-5">
          <h2 className="font-semibold">Recently added</h2>
          <ul className="mt-3 divide-y">{(items.data ?? []).slice(0, 5).map((i) => <li key={i.id} className="flex justify-between gap-2 py-2 text-sm"><span className="truncate">{i.name}</span><span className="shrink-0 text-muted-foreground">{fmtQty(i.quantity, i.unit)}</span></li>)}</ul>
          <Link to="/inventory" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary">Open inventory <ArrowRight className="h-3 w-3" /></Link>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="surface p-5">
          <h2 className="flex items-center gap-2 font-semibold"><HandHeart className="h-4 w-4 text-primary" />Recent food rescue</h2>
          <ul className="mt-3 divide-y text-sm">{(claims.data ?? []).slice(0, 5).map((c: any) => <li key={c.id} className="flex justify-between gap-2 py-2"><span className="truncate">{c.rescue_listings?.title}</span><span className="shrink-0 text-xs font-semibold uppercase text-muted-foreground">{c.status.replace("_", " ")}</span></li>)}
            {(claims.data ?? []).length === 0 && <li className="py-2 text-muted-foreground">No rescue activity yet.</li>}</ul>
        </section>
        <section className="surface p-5">
          <h2 className="font-semibold">Activity log</h2>
          <ul className="mt-3 divide-y text-sm">{(act.data ?? []).slice(0, 6).map((a) => <li key={a.id} className="flex justify-between gap-3 py-2"><span className="min-w-0 truncate">{a.message}</span><span className="shrink-0 text-xs text-muted-foreground">{new Date(a.created_at).toLocaleDateString()}</span></li>)}</ul>
        </section>
      </div>
      <ItemForm open={open} onOpenChange={setOpen} />
    </div>
  );
}
