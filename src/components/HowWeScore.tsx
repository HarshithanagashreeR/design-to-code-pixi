import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePrefs } from "@/lib/api";
import { parseWeights, type RiskWeights } from "@/lib/risk";

export function useAppConfig() {
  return useQuery({ queryKey: ["app_config"], queryFn: async () => {
    const { data, error } = await supabase.from("app_config").select("*");
    if (error) throw error;
    return Object.fromEntries((data ?? []).map((r) => [r.key, r.value])) as Record<string, unknown>;
  } });
}

const ROWS: { k: keyof RiskWeights; title: string; text: string }[] = [
  { k: "expiry", title: "Days to expiry", text: "5 points (>14 days) up to 90 (today). Past the date = Expired, score 100. No date = baseline 15, or 40 for perishables, marked low confidence." },
  { k: "quantity", title: "Quantity vs. your use", text: "If quantity ÷ daily use lasts longer than the days left, up to +20. Finishing in time = −8. Large amounts (≥1 kg) within 3 days = +6. No daily-use figure = no points (insufficient data)." },
  { k: "storage", title: "Storage & perishability", text: "Freezer −20. Dairy, meat or cooked food out of the fridge +12. Fruit/bakery on the counter near its date +4." },
];

export function HowWeScore() {
  const cfg = useAppConfig(); const prefs = usePrefs(); const qc = useQueryClient();
  const defaults = parseWeights(cfg.data?.["risk_weights"]);
  const [w, setW] = useState<RiskWeights>(defaults); const [busy, setBusy] = useState(false);
  useEffect(() => { setW(prefs.data?.risk_weights ? parseWeights(prefs.data.risk_weights) : defaults); }, [prefs.data, cfg.data]); // eslint-disable-line react-hooks/exhaustive-deps
  async function save(next: RiskWeights) {
    if (Object.values(next).some((v) => !(v >= 0 && v <= 3))) return toast.error("Weights must be between 0 and 3");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("user_preferences").update({ risk_weights: next, updated_at: new Date().toISOString() }).eq("user_id", u.user!.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Scoring weights updated"); qc.invalidateQueries();
  }
  return (
    <details className="surface mb-6 p-5">
      <summary className="cursor-pointer font-semibold">How we score</summary>
      <p className="mt-2 text-sm text-muted-foreground">Each item gets a transparent, rule-based score from 0 to 100. Each factor below is multiplied by its weight. Status: 70+ Urgent, 40–69 Use Soon, below 40 Fresh. AI never changes these scores.</p>
      <ul className="mt-4 space-y-4">{ROWS.map((r) => (
        <li key={r.k} className="grid gap-2 sm:grid-cols-[1fr_120px] sm:items-center">
          <div><p className="text-sm font-semibold">{r.title}</p><p className="text-sm text-muted-foreground">{r.text}</p></div>
          <div><Label htmlFor={`w-${r.k}`} className="text-xs">Weight (default {defaults[r.k]})</Label><Input id={`w-${r.k}`} type="number" step="0.1" min={0} max={3} value={w[r.k]} onChange={(e) => setW({ ...w, [r.k]: Number(e.target.value) })} /></div>
        </li>))}</ul>
      <div className="mt-4 flex gap-2"><Button size="sm" onClick={() => save(w)} disabled={busy}>Save weights</Button><Button size="sm" variant="ghost" onClick={() => save(defaults)} disabled={busy}>Reset to defaults</Button></div>
      <p className="mt-3 text-xs text-muted-foreground">Hard rule: expired cooked food or meat always gets a disposal check. This cannot be changed by weights or AI.</p>
    </details>
  );
}
