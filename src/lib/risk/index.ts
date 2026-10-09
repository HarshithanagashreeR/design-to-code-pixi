// Waste-risk engine: pure, rule-based, works without AI.
// Scoring lives in ../domain (shared by browser and server); this module adds planning helpers.
import { assessRisk, rankItems, DEFAULT_WEIGHTS, type FoodItem, type RiskWeights, type RiskResult } from "../domain";

export { assessRisk, rankItems, DEFAULT_WEIGHTS };
export type { RiskWeights, RiskResult };

/** Hard safety rule: expired cooked food or meat always needs a disposal check. AI can never override this. */
export function requiresDisposalCheck(item: Pick<FoodItem, "category">, r: Pick<RiskResult, "days">) {
  return r.days !== null && r.days < 0 && (item.category === "cooked" || item.category === "meat");
}

export type PlanDay = { day: 1 | 2 | 3; label: string; entries: { item: FoodItem; risk: RiskResult }[] };

/** Rule-based 3-day plan: expired + urgent today, use-soon spread over days 2–3. */
export function threeDayPlan(items: FoodItem[], weights?: RiskWeights): PlanDay[] {
  const ranked = rankItems(items, weights).filter((r) => r.risk.status !== "Fresh" && r.risk.status !== "Unknown");
  const days: PlanDay[] = [
    { day: 1, label: "Today", entries: [] },
    { day: 2, label: "Tomorrow", entries: [] },
    { day: 3, label: "Day after", entries: [] },
  ];
  const soon: typeof ranked = [];
  for (const r of ranked) {
    if (r.risk.status === "Expired" || r.risk.status === "Urgent" || (r.risk.days !== null && r.risk.days <= 1)) days[0].entries.push(r);
    else soon.push(r);
  }
  soon.forEach((r) => {
    const d = r.risk.days ?? 3;
    days[d <= 2 ? 1 : 2].entries.push(r);
  });
  return days;
}

export function parseWeights(v: unknown): RiskWeights {
  const w = (v ?? {}) as Partial<RiskWeights>;
  return { expiry: Number(w.expiry ?? 1), quantity: Number(w.quantity ?? 1), storage: Number(w.storage ?? 1) };
}
