import queueImg from "@/assets/auth-produce.jpg";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Sparkles, Loader2, ShieldAlert, Info } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { RiskBadge, ScoreBar } from "@/components/RiskBadge";
import { useItems, usePrefs } from "@/lib/api";
import { rankItems, prefsWeights, fmtQty, type RiskStatus } from "@/lib/domain";
import { optimizeInventory } from "@/lib/ai.functions";
import { HowWeScore } from "@/components/HowWeScore";
import { threeDayPlan } from "@/lib/risk";

export const Route = createFileRoute("/_authenticated/optimize")({
  head: () => ({ meta: [{ title: "Waste Prevention Engine — WasteWise AI" }, { name: "description", content: "Ranked, explainable action plan for food at risk." }, { property: "og:title", content: "Waste Prevention Engine — WasteWise AI" }, { property: "og:description", content: "Ranked, explainable action plan for food at risk." }] }),
  component: Optimize,
});

type Plan = Awaited<ReturnType<typeof optimizeInventory>>;
const ACTION_LINK: Record<string, { to: "/recipes" | "/rescue" | "/inventory" | "/assistant"; label: string }> = {
  recipe: { to: "/recipes", label: "Generate recipe" }, donate: { to: "/rescue", label: "List for rescue" },
  plan: { to: "/recipes", label: "Plan meals" }, storage: { to: "/assistant", label: "Storage guidance" },
  dispose: { to: "/inventory", label: "Log outcome" }, consume: { to: "/inventory", label: "Open item" },
};

function Optimize() {
  const items = useItems(); const prefs = usePrefs();
  const run = useServerFn(optimizeInventory);
  const [plan, setPlan] = useState<Plan | null>(null); const [busy, setBusy] = useState(false);
  const days = useMemo(() => threeDayPlan(items.data ?? [], prefsWeights(prefs.data)), [items.data, prefs.data]);
  const queue = useMemo(() => rankItems(items.data ?? [], prefsWeights(prefs.data)), [items.data, prefs.data]);

  async function go() {
    setBusy(true);
    try { const p = await run(); setPlan(p); if (p.aiError) toast.message("AI enrichment unavailable — showing rule-based plan"); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="fade-up">
      <PageHeader eyebrow="Use these first" image={queueImg} imageAlt="Fresh produce" title="Priority Queue" subtitle="A rule-based score (0–100) from days to expiry, quantity versus expected use, and storage. AI can add tips, but never overrides safety rules or invents items."
        actions={<Button onClick={go} disabled={busy || queue.length === 0}>{busy ? <Loader2 className="animate-spin" /> : <Sparkles />}Optimize my inventory</Button>} />

      <p className="mb-4 flex gap-2 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning-foreground"><ShieldAlert className="h-4 w-4 shrink-0" />Expiry risk is not a spoilage test. It can't tell you whether food is safe — always inspect food and follow official guidance.</p>
      <HowWeScore />
      {plan && (
        <section className="surface mb-6 p-5">
          <h2 className="font-semibold">Your 3-day plan <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-bold text-muted-foreground">Rule-based</span></h2>
          <div className="mt-3 grid gap-3 md:grid-cols-3">{days.map((d) => (
            <div key={d.day} className="rounded-lg border p-3"><p className="text-sm font-bold">{d.label}</p>
              {d.entries.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Nothing scheduled.</p> :
                <ul className="mt-2 space-y-1.5 text-sm">{d.entries.map(({ item, risk }) => <li key={item.id}><span className="font-medium">{item.name}</span> — <span className="text-muted-foreground">{risk.actionLabel}</span></li>)}</ul>}
            </div>))}</div>
        </section>
      )}
      {plan && (
        <section className="surface mb-6 border-primary/30 p-5">
          <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">Your action plan</h2>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${plan.source === "ai" ? "bg-secondary text-primary" : "bg-muted text-muted-foreground"}`}>{plan.source === "ai" ? "Live AI" : "Offline fallback"}</span></div>
          <p className="mt-2 text-sm">{plan.summary}</p>
          {plan.aiError && <p className="mt-1 text-xs text-muted-foreground">AI note: {plan.aiError}</p>}
          <ol className="mt-4 space-y-3">
            {plan.plan.map((p, i) => (
              <li key={p.item_id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-bold text-muted-foreground">#{i + 1}</span><p className="font-semibold">{p.name}</p><span className="text-sm text-muted-foreground">{p.quantity}</span><RiskBadge status={p.status as RiskStatus} score={p.score} /></div>
                <p className="mt-2 text-sm"><span className="font-semibold">Action:</span> {p.action_label}</p>
                <p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground">Why:</span> {p.reasons.join("; ")}</p>
                <p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground">Benefit:</span> {p.benefit}</p>
                {p.ai_note && <p className="mt-2 rounded-md bg-secondary px-3 py-2 text-sm text-secondary-foreground"><Sparkles className="mr-1 inline h-3 w-3" />{p.ai_note}</p>}
                {p.safety !== "—" && <p className="mt-2 flex gap-1.5 text-xs text-warning-foreground"><ShieldAlert className="h-3.5 w-3.5 shrink-0" />{p.safety}</p>}
                <Button asChild size="sm" variant="outline" className="mt-3"><Link to={ACTION_LINK[p.action].to} search={p.action === "donate" ? { donate: p.item_id } : undefined}>{ACTION_LINK[p.action].label}</Link></Button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <h2 className="mb-3 font-semibold">Priority queue</h2>
      {queue.length === 0 ? <EmptyState icon={Sparkles} title="Nothing to prioritise yet" text="Scan your first item or add food to see its waste-risk ranking and a 3-day plan." action={<Button asChild><Link to="/inventory">Scan your first item</Link></Button>} /> : (
        <div className="surface overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="p-3">Item</th><th className="p-3">Risk</th><th className="p-3 w-40">Score</th><th className="p-3">Main reason</th><th className="p-3">Next action</th></tr></thead>
            <tbody className="divide-y">{queue.map(({ item, risk }) => (
              <tr key={item.id}><td className="p-3"><p className="font-semibold">{item.name}</p><p className="text-xs text-muted-foreground">{fmtQty(item.quantity, item.unit)}</p></td><td className="p-3"><RiskBadge status={risk.status} /></td><td className="p-3"><div className="flex items-center gap-2"><span className="w-7 font-mono">{risk.score}</span><ScoreBar score={risk.score} /></div></td><td className="p-3 text-muted-foreground">{risk.factors[0]?.label}</td><td className="p-3">{risk.actionLabel}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p className="mt-4 flex gap-2 text-xs text-muted-foreground"><Info className="h-3.5 w-3.5 shrink-0" />An expiry-risk score is not a microbial spoilage detector and never proves food is safe or unsafe. Adjust scoring weights in Settings.</p>
    </div>
  );
}
