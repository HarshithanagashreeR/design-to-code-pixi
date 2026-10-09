// Pure domain logic shared by browser and server. No I/O here.
import type { Database } from "@/integrations/supabase/types";

export type FoodItem = Database["public"]["Tables"]["food_items"]["Row"];
export type Listing = Database["public"]["Tables"]["rescue_listings"]["Row"];
export type Claim = Database["public"]["Tables"]["rescue_claims"]["Row"];
export type Prefs = Database["public"]["Tables"]["user_preferences"]["Row"];

export const CATEGORIES = ["vegetables", "fruits", "dairy", "grains", "cooked", "bakery", "meat", "other"] as const;
export const UNITS = ["kg", "g", "l", "ml", "pcs", "servings", "pack"] as const;
export const STORAGE = ["fridge", "freezer", "pantry", "counter"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<string, string> = {
  vegetables: "Vegetables", fruits: "Fruits", dairy: "Dairy", grains: "Grains",
  cooked: "Cooked food", bakery: "Bakery", meat: "Meat & fish", other: "Other",
};

export function toKg(qty: number, unit: string, perUnit?: number | null): number | null {
  switch (unit) {
    case "kg": case "l": return qty;
    case "g": case "ml": return qty / 1000;
    default: return perUnit ? qty * perUnit : null;
  }
}

export function daysUntil(date: string | null): number | null {
  if (!date) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(date + "T00:00:00");
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export type RiskWeights = { expiry: number; quantity: number; storage: number };
export const DEFAULT_WEIGHTS: RiskWeights = { expiry: 1, quantity: 1, storage: 1 };

export type RiskStatus = "Fresh" | "Use Soon" | "Urgent" | "Expired" | "Unknown";
export type ActionKind = "consume" | "recipe" | "plan" | "donate" | "storage" | "dispose";

export type RiskResult = {
  score: number;
  status: RiskStatus;
  days: number | null;
  factors: { label: string; points: number }[];
  confidence: "high" | "medium" | "low";
  action: ActionKind;
  actionLabel: string;
  benefit: string;
  safety: string;
  donationEligible: boolean;
};

const PERISHABLE = new Set(["dairy", "meat", "cooked"]);

function expiryPoints(days: number): number {
  if (days < 0) return 100;
  if (days === 0) return 90;
  if (days === 1) return 80;
  if (days === 2) return 68;
  if (days === 3) return 58;
  if (days <= 5) return 45;
  if (days <= 7) return 32;
  if (days <= 14) return 15;
  return 5;
}

/** Transparent rule-based waste-risk score (0–100). Not a spoilage detector. */
export function assessRisk(item: Pick<FoodItem, "category" | "quantity" | "unit" | "expiry_date" | "storage" | "daily_use" | "name" | "kg_per_unit"> & { expiry_source?: string | null }, weights: RiskWeights = DEFAULT_WEIGHTS): RiskResult {
  const days = daysUntil(item.expiry_date);
  const factors: { label: string; points: number }[] = [];
  let confidence: RiskResult["confidence"] = "high";

  let base: number;
  if (days === null) {
    base = PERISHABLE.has(item.category) ? 40 : 15;
    confidence = "low";
    factors.push({ label: `No expiry date recorded — baseline for ${CATEGORY_LABEL[item.category] ?? item.category}`, points: Math.round(base * weights.expiry) });
  } else {
    base = expiryPoints(days);
    if (item.expiry_source === "estimated") {
      confidence = "low";
      factors.push({ label: "Date confidence: low — this date is a typical shelf-life estimate, not read from a label", points: 0 });
    }
    factors.push({
      label: days < 0 ? `Expiry date passed ${-days} day(s) ago` : days === 0 ? "Expires today" : `${days} day(s) until recorded expiry`,
      points: Math.round(base * weights.expiry),
    });
  }
  let score = base * weights.expiry;

  // Quantity vs expected consumption
  if (item.daily_use && days !== null && days >= 0) {
    const daysToFinish = Number(item.quantity) / Number(item.daily_use);
    const window = Math.max(days, 0.5);
    if (daysToFinish > window) {
      const pts = Math.min(20, Math.round(((daysToFinish - window) / window) * 10));
      score += pts * weights.quantity;
      factors.push({ label: `At current use (${item.daily_use} ${item.unit}/day) it lasts ~${daysToFinish.toFixed(1)} days — longer than the time left`, points: Math.round(pts * weights.quantity) });
    } else {
      score -= 8 * weights.quantity;
      factors.push({ label: "Expected to be finished before expiry at current use", points: Math.round(-8 * weights.quantity) });
    }
  } else if (!item.daily_use) {
    if (confidence === "high") confidence = "medium";
  }
  const kg = toKg(Number(item.quantity), item.unit, item.kg_per_unit);
  if (kg !== null && kg >= 1 && days !== null && days <= 3) {
    score += 6 * weights.quantity;
    factors.push({ label: `Large quantity (~${kg.toFixed(1)} kg) close to expiry`, points: Math.round(6 * weights.quantity) });
  }

  // Storage
  if (item.storage === "freezer") {
    score -= 20 * weights.storage;
    factors.push({ label: "Stored frozen — slows deterioration", points: Math.round(-20 * weights.storage) });
  } else if (PERISHABLE.has(item.category) && (item.storage === "counter" || item.storage === "pantry")) {
    score += 12 * weights.storage;
    factors.push({ label: "Perishable item stored without refrigeration", points: Math.round(12 * weights.storage) });
  } else if ((item.category === "fruits" || item.category === "bakery") && item.storage === "counter" && days !== null && days <= 2) {
    score += 4 * weights.storage;
    factors.push({ label: "On the counter close to its date", points: Math.round(4 * weights.storage) });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const expired = days !== null && days < 0;
  const status: RiskStatus = expired ? "Expired" : days === null && score < 40 ? "Unknown" : score >= 70 ? "Urgent" : score >= 40 ? "Use Soon" : "Fresh";
  if (expired) score = 100;

  const donationEligible = !expired && days !== null && days >= 1 && item.category !== "meat" && item.storage !== "counter" || (!expired && days !== null && days >= 2 && ["fruits", "vegetables", "bakery", "grains"].includes(item.category));
  const surplus = item.daily_use && days !== null ? Number(item.quantity) / Number(item.daily_use) > Math.max(days, 1) * 1.5 : false;

  let action: ActionKind; let actionLabel: string; let benefit: string; let safety: string;
  if (expired) {
    action = "dispose";
    actionLabel = "Check carefully; dispose if unsuitable";
    benefit = "Prevents risky consumption. Log it to understand your waste patterns.";
    safety = item.category === "dairy" || item.category === "meat" || item.category === "cooked"
      ? "Past a use-by date, perishable foods should not be eaten or donated."
      : "A best-before date is about quality; inspect look, smell and texture. Never donate expired food.";
  } else if (status === "Urgent" && surplus && donationEligible) {
    action = "donate";
    actionLabel = "Share the surplus via Food Rescue";
    benefit = "You likely can't finish it in time — someone else can.";
    safety = "Only share sealed or properly stored food with accurate allergen info.";
  } else if (status === "Urgent") {
    action = item.category === "meat" || item.category === "bakery" ? "storage" : "recipe";
    actionLabel = action === "storage" ? "Cook or freeze today" : "Cook it today — generate a recipe";
    benefit = "Using it today avoids losing it entirely.";
    safety = item.category === "meat" ? "Cook poultry to 74°C. Freeze before the use-by date if not cooking." : item.category === "cooked" ? "Reheat leftovers until steaming hot; eat within 1–2 days of cooking." : "Inspect before use.";
  } else if (status === "Use Soon") {
    action = "plan";
    actionLabel = "Plan it into meals in the next 2–3 days";
    benefit = "Scheduling it now prevents last-minute waste.";
    safety = "Keep refrigerated items below 5°C.";
  } else {
    action = "consume";
    actionLabel = "No action needed yet";
    benefit = "Keep using as normal.";
    safety = "—";
  }

  return { score, status, days, factors, confidence, action, actionLabel, benefit, safety, donationEligible };
}

export function prefsWeights(p?: Prefs | null): RiskWeights {
  const w = (p?.risk_weights ?? {}) as Partial<RiskWeights>;
  return { expiry: Number(w.expiry ?? 1), quantity: Number(w.quantity ?? 1), storage: Number(w.storage ?? 1) };
}

export function rankItems(items: FoodItem[], weights?: RiskWeights) {
  return items
    .filter((i) => i.status === "active" && Number(i.quantity) > 0)
    .map((item) => ({ item, risk: assessRisk(item, weights) }))
    .sort((a, b) => b.risk.score - a.risk.score);
}

export const STATUS_STYLE: Record<RiskStatus, string> = {
  Fresh: "bg-success-soft text-primary",
  "Use Soon": "bg-warning-soft text-warning-foreground",
  Urgent: "bg-danger-soft text-destructive",
  Expired: "bg-destructive text-destructive-foreground",
  Unknown: "bg-muted text-muted-foreground",
};

export function fmtQty(q: number | string, unit: string) {
  const n = Number(q);
  return `${Number.isInteger(n) ? n : n.toFixed(2).replace(/\.?0+$/, "")} ${unit}`;
}

export function listingEffectiveStatus(l: Listing): string {
  if ((l.status === "available") && new Date(l.pickup_deadline).getTime() <= Date.now()) return "expired";
  return l.status;
}

export function containsAllergen(text: string, allergies: string[]): string | null {
  const t = text.toLowerCase();
  const syn: Record<string, string[]> = {
    dairy: ["milk", "paneer", "yogurt", "curd", "cheese", "butter", "cream", "ghee", "dairy"],
    egg: ["egg"], gluten: ["bread", "wheat", "flour", "tortilla", "pasta", "oats", "gluten", "croissant"],
    nuts: ["nut", "almond", "cashew", "walnut", "peanut"], peanut: ["peanut"], soy: ["soy", "tofu"],
    fish: ["fish", "salmon", "tuna"], shellfish: ["shrimp", "prawn", "crab"],
  };
  for (const a of allergies) {
    const key = a.trim().toLowerCase(); if (!key) continue;
    const terms = syn[key] ?? [key];
    if (terms.some((s) => t.includes(s))) return a;
  }
  return null;
}

/* ---------- Photo-detected sub-type + urgency buckets ---------- */
export const SUB_CATEGORIES = ["leafy_greens", "root_vegetables", "gourds", "other_vegetables", "fruits", "dairy", "grains_pulses", "bakery", "cooked", "other"] as const;
export const SUB_CATEGORY_LABEL: Record<string, string> = {
  leafy_greens: "Leafy greens", root_vegetables: "Root vegetables", gourds: "Gourds & fruit-vegetables", other_vegetables: "Other vegetables",
  fruits: "Fruits", dairy: "Dairy", grains_pulses: "Grains & pulses", bakery: "Bakery", cooked: "Cooked food", other: "Other",
};
/** Lower = cook earlier when dates tie: leafy first, soft next, roots last. */
export const SUB_CATEGORY_PRIORITY: Record<string, number> = { leafy_greens: 0, cooked: 0, dairy: 1, gourds: 2, fruits: 2, other_vegetables: 3, bakery: 3, root_vegetables: 5, grains_pulses: 6, other: 4 };
export function defaultSubCategory(category: string): string {
  return ({ vegetables: "other_vegetables", fruits: "fruits", dairy: "dairy", grains: "grains_pulses", bakery: "bakery", cooked: "cooked" } as Record<string, string>)[category] ?? "other";
}
export type UrgencyBucket = "discard" | "today" | "soon" | "week" | "nodate";
export const URGENCY_LABEL: Record<UrgencyBucket, string> = { discard: "Discard", today: "Cook today", soon: "Cook in 2-3 days", week: "Keeps this week", nodate: "No date" };
export function urgencyBucket(item: Pick<FoodItem, "expiry_date"> & { visual_condition?: string | null }): UrgencyBucket {
  if (item.visual_condition === "visible_spoilage") return "discard";
  const d = daysUntil(item.expiry_date);
  if (d === null) return "nodate";
  if (d < 0) return "discard";
  if (d <= 1) return "today";
  if (d <= 3) return "soon";
  return "week";
}
