import { describe, it, expect } from "vitest";
import { assessRisk, threeDayPlan, requiresDisposalCheck, parseWeights } from "./index";

const iso = (d: number) => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
const base = { name: "Test", category: "vegetables", quantity: 1, unit: "kg", expiry_date: iso(5), storage: "fridge", daily_use: null, kg_per_unit: null } as const;

describe("assessRisk", () => {
  it("scores within 0–100", () => {
    for (const d of [-10, -1, 0, 1, 3, 7, 30, 365]) {
      const r = assessRisk({ ...base, expiry_date: iso(d) });
      expect(r.score).toBeGreaterThanOrEqual(0); expect(r.score).toBeLessThanOrEqual(100);
    }
  });
  it("expired items are always 100 and Expired", () => {
    const r = assessRisk({ ...base, expiry_date: iso(-1), storage: "freezer" });
    expect(r.status).toBe("Expired"); expect(r.score).toBe(100); expect(r.action).toBe("dispose");
  });
  it("missing expiry yields low confidence and never invents a date", () => {
    const r = assessRisk({ ...base, expiry_date: null });
    expect(r.days).toBeNull(); expect(r.confidence).toBe("low");
    expect(r.factors[0].label).toMatch(/No expiry date recorded/);
  });
  it("closer expiry means higher risk", () => {
    expect(assessRisk({ ...base, expiry_date: iso(1) }).score).toBeGreaterThan(assessRisk({ ...base, expiry_date: iso(10) }).score);
  });
  it("freezer lowers risk; unrefrigerated perishables raise it", () => {
    const fridge = assessRisk({ ...base, category: "dairy", expiry_date: iso(3) }).score;
    expect(assessRisk({ ...base, category: "dairy", expiry_date: iso(3), storage: "freezer" }).score).toBeLessThan(fridge);
    expect(assessRisk({ ...base, category: "dairy", expiry_date: iso(3), storage: "counter" }).score).toBeGreaterThan(fridge);
  });
  it("quantity above household use adds a plain-English reason", () => {
    const r = assessRisk({ ...base, quantity: 2, daily_use: 0.2, expiry_date: iso(2) });
    expect(r.factors.some((f) => /lasts ~10.0 days/.test(f.label))).toBe(true);
  });
  it("zero weights neutralise a factor", () => {
    const r = assessRisk({ ...base, expiry_date: iso(1) }, { expiry: 0, quantity: 0, storage: 0 });
    expect(r.score).toBe(0);
  });
  it("expired meat/cooked always requires a disposal check", () => {
    const r = assessRisk({ ...base, category: "meat", expiry_date: iso(-1) });
    expect(requiresDisposalCheck({ category: "meat" }, r)).toBe(true);
    expect(requiresDisposalCheck({ category: "grains" }, r)).toBe(false);
  });
  it("parses partial weights with defaults", () => {
    expect(parseWeights({ expiry: 2 })).toEqual({ expiry: 2, quantity: 1, storage: 1 });
    expect(parseWeights(null)).toEqual({ expiry: 1, quantity: 1, storage: 1 });
  });
});

describe("threeDayPlan", () => {
  it("puts urgent/expired on day 1 and excludes fresh", () => {
    const mk = (id: string, d: number) => ({ ...base, id, user_id: "u", status: "active", initial_quantity: 1, expiry_date: iso(d) }) as never;
    const plan = threeDayPlan([mk("a", 0), mk("b", 3), mk("c", 60)]);
    expect(plan[0].entries.map((e) => e.item.id)).toContain("a");
    expect(plan.flatMap((p) => p.entries).map((e) => e.item.id)).not.toContain("c");
  });
});
