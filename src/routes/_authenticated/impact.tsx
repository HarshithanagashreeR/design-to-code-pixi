import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Download, Leaf, HandHeart, Trash2, Wallet, Cloud, Info } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { useConsumption, useDonations, usePrefs, useUser } from "@/lib/api";
import { computeImpact, weeklySeries } from "@/lib/impact";
import { CATEGORY_LABEL } from "@/lib/domain";

export const Route = createFileRoute("/_authenticated/impact")({
  head: () => ({ meta: [{ title: "Impact Analytics — WasteWise AI" }, { name: "description", content: "Food saved, money saved and estimated emissions avoided." }, { property: "og:title", content: "Impact Analytics — WasteWise AI" }, { property: "og:description", content: "Food saved, money saved and estimated emissions avoided." }] }),
  component: Impact,
});

function monthlySeries(cons: any[], dons: any[], uid?: string) {
  const out: { label: string; saved: number; discarded: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1); const k = `${d.getFullYear()}-${d.getMonth()}`;
    const m = (s: string) => { const x = new Date(s); return `${x.getFullYear()}-${x.getMonth()}` === k; };
    out.push({ label: d.toLocaleString("en", { month: "short" }),
      saved: +(cons.filter((c) => c.outcome === "consumed" && c.before_expiry !== false && m(c.occurred_at)).reduce((s, c) => s + Number(c.kg ?? 0), 0) + dons.filter((x) => x.donor_id === uid && m(x.occurred_at)).reduce((s, x) => s + Number(x.kg ?? 0), 0)).toFixed(2),
      discarded: +cons.filter((c) => c.outcome === "discarded" && m(c.occurred_at)).reduce((s, c) => s + Number(c.kg ?? 0), 0).toFixed(2) });
  }
  return out;
}

function Impact() {
  const cons = useConsumption(); const dons = useDonations(); const prefs = usePrefs(); const user = useUser();
  const [range, setRange] = useState<"weekly" | "monthly">("weekly");
  const [excludeDemo, setExcludeDemo] = useState(false);
  const factor = Number(prefs.data?.emission_factor ?? 2.5);
  const c = useMemo(() => (cons.data ?? []).filter((x) => !excludeDemo || !x.is_demo), [cons.data, excludeDemo]);
  const d = useMemo(() => (dons.data ?? []).filter((x) => !excludeDemo || !x.is_demo), [dons.data, excludeDemo]);
  const im = useMemo(() => computeImpact(c, d, user.data?.id, factor), [c, d, user.data, factor]);
  const series = useMemo(() => range === "weekly" ? weeklySeries(c, d, user.data?.id, 8).map((w) => ({ label: w.label, saved: +(w.consumed + w.donated).toFixed(2), discarded: w.discarded })) : monthlySeries(c, d, user.data?.id), [range, c, d, user.data]);
  const byCat = useMemo(() => {
    const m = new Map<string, { cat: string; consumed: number; donated: number; discarded: number }>();
    const g = (k: string) => { if (!m.has(k)) m.set(k, { cat: CATEGORY_LABEL[k] ?? k, consumed: 0, donated: 0, discarded: 0 }); return m.get(k)!; };
    im.saved.forEach((x) => g(x.category).consumed += Number(x.kg ?? 0));
    im.donated.forEach((x) => g(x.category).donated += Number(x.kg ?? 0));
    im.discarded.forEach((x) => g(x.category).discarded += Number(x.kg ?? 0));
    return Array.from(m.values()).map((v) => ({ ...v, consumed: +v.consumed.toFixed(2), donated: +v.donated.toFixed(2), discarded: +v.discarded.toFixed(2) }));
  }, [im]);

  function exportCsv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["date", "type", "item", "category", "quantity", "unit", "kg", "value_inr", "counts_as_saved", "demo"]];
    c.forEach((x) => rows.push([x.occurred_at, x.outcome, x.item_name, x.category, String(x.quantity), x.unit, String(x.kg ?? ""), String(x.value ?? ""), String(x.outcome === "consumed" && x.before_expiry !== false), String(x.is_demo)]));
    d.forEach((x) => rows.push([x.occurred_at, x.donor_id === user.data?.id ? "donated" : "received", x.item_name, x.category, String(x.quantity), x.unit, String(x.kg ?? ""), "", String(x.donor_id === user.data?.id), String(x.is_demo)]));
    const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `wastewise-impact-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url);
  }

  const cards = [
    { icon: Leaf, label: "Food saved", value: `${im.kgSaved.toFixed(1)} kg`, hint: "Measured from recorded events" },
    { icon: HandHeart, label: "Donated & collected", value: `${im.kgDonated.toFixed(1)} kg`, hint: `${im.donated.length} completed handovers` },
    { icon: Trash2, label: "Discarded", value: `${im.kgDiscarded.toFixed(1)} kg`, hint: `${im.discarded.length} recorded` },
    { icon: Wallet, label: "Money saved", value: `₹${im.money.toFixed(0)}`, hint: "Estimated from entered prices" },
    { icon: Cloud, label: "Emissions avoided", value: `${im.co2.toFixed(1)} kg CO₂e`, hint: "Estimate, not a measurement" },
  ];

  return (
    <div className="fade-up">
      <PageHeader title="Impact Analytics" subtitle="Every number below comes from your recorded consumption and completed donation events." actions={<Button variant="outline" onClick={exportCsv}><Download />Download CSV</Button>} />
      <label className="mb-4 flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={excludeDemo} onChange={(e) => setExcludeDemo(e.target.checked)} />Exclude demo data ({im.demoShare} of {im.total} saved events are demo)</label>

      <section className="mb-6 rounded-2xl bg-forest p-6 text-primary-foreground sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-sage">Impact summary</p>
        <p className="mt-2 font-display text-3xl sm:text-4xl">{im.kgSaved.toFixed(1)} kg of food kept in use</p>
        <p className="mt-2 max-w-2xl text-primary-foreground/80">{im.saved.length} items used before expiry and {im.donated.length} completed donations — roughly {im.co2.toFixed(1)} kg CO₂e avoided (estimate) and ₹{im.money.toFixed(0)} not thrown away.</p>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{cards.map(({ icon: Icon, label, value, hint }) => (
        <div key={label} className="surface p-4"><Icon className="h-4 w-4 text-primary" /><p className="mt-2 text-xs text-muted-foreground">{label}</p><p className="text-xl font-extrabold">{value}</p><p className="text-[11px] text-muted-foreground">{hint}</p></div>
      ))}</div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="surface p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Trend (kg)</h2>
            <div className="flex gap-1">{(["weekly", "monthly"] as const).map((r) => <Button key={r} size="sm" variant={range === r ? "secondary" : "ghost"} onClick={() => setRange(r)} className="capitalize">{r}</Button>)}</div></div>
          <div className="mt-4 h-64"><ResponsiveContainer><BarChart data={series}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} /><XAxis dataKey="label" fontSize={12} stroke="var(--muted-foreground)" /><YAxis fontSize={12} stroke="var(--muted-foreground)" /><Tooltip /><Legend /><Bar dataKey="saved" name="Saved" fill="var(--chart-1)" radius={[4, 4, 0, 0]} /><Bar dataKey="discarded" name="Discarded" fill="var(--chart-4)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </section>
        <section className="surface p-5">
          <h2 className="font-semibold">By category (kg)</h2>
          <div className="mt-4 h-64"><ResponsiveContainer><BarChart data={byCat} layout="vertical"><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} /><XAxis type="number" fontSize={12} stroke="var(--muted-foreground)" /><YAxis type="category" dataKey="cat" width={90} fontSize={12} stroke="var(--muted-foreground)" /><Tooltip /><Legend /><Bar dataKey="consumed" name="Used" stackId="a" fill="var(--chart-1)" /><Bar dataKey="donated" name="Donated" stackId="a" fill="var(--chart-2)" /><Bar dataKey="discarded" name="Discarded" stackId="a" fill="var(--chart-4)" /></BarChart></ResponsiveContainer></div>
        </section>
      </div>

      <section className="surface mt-6 p-5">
        <h2 className="font-semibold">Recent events</h2>
        <ul className="mt-3 divide-y text-sm">{[...c.map((x) => ({ id: x.id, at: x.occurred_at, t: x.outcome, n: x.item_name, kg: x.kg, demo: x.is_demo })), ...d.map((x) => ({ id: x.id, at: x.occurred_at, t: x.donor_id === user.data?.id ? "donated" : "received", n: x.item_name, kg: x.kg, demo: x.is_demo }))]
          .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10).map((e) => (
            <li key={e.id} className="flex justify-between gap-3 py-2"><span className="min-w-0 truncate"><span className="font-semibold capitalize">{e.t}</span> · {e.n}{e.demo && " (demo)"}</span><span className="shrink-0 text-muted-foreground">{e.kg != null ? `${Number(e.kg).toFixed(2)} kg` : "weight unknown"} · {new Date(e.at).toLocaleDateString()}</span></li>
          ))}</ul>
      </section>

      <section className="mt-6 rounded-xl border bg-muted/50 p-5 text-sm">
        <h2 className="flex items-center gap-2 font-semibold"><Info className="h-4 w-4" />Calculation policy</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          <li><b>Food saved</b> = items you logged as used on or before their expiry date + donations you made that reached COMPLETED. Each event counts once; recipients' received food isn't double-counted.</li>
          <li>Weights use actual quantities: g/ml convert to kg/l; pieces and servings count only when you gave a weight per unit ({im.unweighed} event(s) excluded from kg totals).</li>
          <li><b>Money saved</b> = proportional share of the price you entered for each used item.</li>
          <li><b>Emissions avoided</b> = kg saved × {factor} kg CO₂e/kg — an illustrative average for mixed food waste (configurable in Settings). It's an estimate, not a direct measurement.</li>
        </ul>
      </section>
    </div>
  );
}
