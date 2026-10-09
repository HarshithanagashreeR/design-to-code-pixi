import type { Database } from "@/integrations/supabase/types";
type Consumption = Database["public"]["Tables"]["consumption_events"]["Row"];
type Donation = Database["public"]["Tables"]["donation_events"]["Row"];

/**
 * Calculation policy:
 * - Food saved = consumption events with outcome "consumed" recorded on/before expiry (or no date recorded)
 *   + donation events where the current user is the donor (completed handovers only). Each event counts once.
 * - Only events with a known weight (kg) contribute to kg totals.
 * - Money saved = sum of recorded item value on qualifying consumption events.
 * - Emissions avoided = kg saved × configurable emission factor (estimate, not a measurement).
 */
export function computeImpact(consIn: Consumption[], donsIn: Donation[], userId: string | undefined, factor: number) {
  const uniq = <T extends { id: string }>(a: T[]) => Array.from(new Map(a.map((x) => [x.id, x])).values());
  const cons = uniq(consIn); const dons = uniq(donsIn);
  const saved = cons.filter((c) => c.outcome === "consumed" && c.before_expiry !== false);
  const discarded = cons.filter((c) => c.outcome === "discarded");
  const offPlatform = cons.filter((c) => c.outcome === "donated");
  const donated = dons.filter((d) => d.donor_id === userId);
  const received = dons.filter((d) => d.recipient_id === userId);
  const sum = (a: { kg: number | null }[]) => a.reduce((s, x) => s + (x.kg ? Number(x.kg) : 0), 0);
  const kgConsumed = sum(saved); const kgDonated = sum(donated); const kgDiscarded = sum(discarded);
  const kgSaved = kgConsumed + kgDonated;
  const money = saved.reduce((s, c) => s + (c.value ? Number(c.value) : 0), 0);
  const unweighed = [...saved, ...donated].filter((x) => x.kg == null).length;
  const demoShare = [...saved, ...donated].filter((x) => x.is_demo).length;
  return { offPlatform, saved, discarded, donated, received, kgConsumed, kgDonated, kgDiscarded, kgSaved, money, co2: kgSaved * factor, unweighed, demoShare, total: saved.length + donated.length };
}

export function weeklySeries(cons: Consumption[], dons: Donation[], userId: string | undefined, weeks = 8) {
  const now = new Date();
  const out: { label: string; consumed: number; donated: number; discarded: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const end = new Date(now); end.setDate(now.getDate() - i * 7);
    const start = new Date(end); start.setDate(end.getDate() - 7);
    const inR = (d: string) => { const t = new Date(d).getTime(); return t > start.getTime() && t <= end.getTime(); };
    out.push({
      label: `${end.getDate()}/${end.getMonth() + 1}`,
      consumed: +cons.filter((c) => c.outcome === "consumed" && c.before_expiry !== false && inR(c.occurred_at)).reduce((s, c) => s + Number(c.kg ?? 0), 0).toFixed(2),
      donated: +dons.filter((d) => d.donor_id === userId && inR(d.occurred_at)).reduce((s, d) => s + Number(d.kg ?? 0), 0).toFixed(2),
      discarded: +cons.filter((c) => c.outcome === "discarded" && inR(c.occurred_at)).reduce((s, c) => s + Number(c.kg ?? 0), 0).toFixed(2),
    });
  }
  return out;
}
