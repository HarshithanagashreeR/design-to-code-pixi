import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AiUnavailableError } from "./ai-gateway";
import { callAi } from "./gemini";
import { assessRisk, prefsWeights, containsAllergen, SUB_CATEGORY_PRIORITY, type FoodItem } from "./domain";

export type PlanUse = { inventory_item_id: string; name: string; use_amount: number; unit: string };
export type PlanRecipe = { minutes: number; steps: string[]; prepare_by: string; reason: string; extra: string[] };
type Entry = { day: number; slot: "breakfast" | "lunch" | "dinner"; dish: string; uses: PlanUse[]; recipe: PlanRecipe };

const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysFrom = (today: string, exp: string | null) => exp ? Math.round((Date.parse(exp + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000) : null;
const errMsg = (e: unknown) => e instanceof AiUnavailableError ? e.message : (console.error("[plan]", e), "AI service unavailable");

export const planWeek = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const [{ data: rows }, { data: prefs }, { data: prof }] = await Promise.all([
      sb.from("food_items").select("*").eq("status", "active"),
      sb.from("user_preferences").select("*").maybeSingle(),
      sb.from("profiles").select("household_size").maybeSingle(),
    ]);
    const allergies: string[] = (prefs?.allergies ?? []).filter(Boolean);
    const diet: string[] = (prefs?.dietary ?? []).filter(Boolean);
    const servings = prof?.household_size ?? 2;
    const excluded: string[] = [];
    const usable = ((rows ?? []) as FoodItem[]).filter((i) => {
      const d = daysFrom(data.today, i.expiry_date);
      const ok = (d === null || d >= 0) && i.visual_condition !== "visible_spoilage" && Number(i.quantity) > 0 && !containsAllergen(i.name + " " + i.category, allergies);
      if (!ok) excluded.push(i.name);
      return ok;
    });
    const w = prefsWeights(prefs);
    const scored = usable.map((item) => ({ item, risk: assessRisk(item, w), days: daysFrom(data.today, item.expiry_date) }))
      .sort((a, b) => (a.days ?? 99) - (b.days ?? 99) || (SUB_CATEGORY_PRIORITY[a.item.sub_category] ?? 4) - (SUB_CATEGORY_PRIORITY[b.item.sub_category] ?? 4) || b.risk.score - a.risk.score);
    const byId = new Map(scored.map((s) => [s.item.id, s]));
    if (scored.length === 0) return { source: "curated" as const, count: 0, excluded, aiError: "No usable items" };

    const lastDay = (id: string) => Math.min(6, byId.get(id)?.days ?? 6);
    function validate(list: Entry[]): Entry[] {
      return list.filter((e) => {
        e.uses = e.uses.filter((u) => byId.has(u.inventory_item_id)).map((u) => { const it = byId.get(u.inventory_item_id)!.item; return { inventory_item_id: it.id, name: it.name, unit: it.unit, use_amount: Math.max(0, Math.min(Number(it.quantity), Number(u.use_amount) || 0)) }; });
        if (!e.uses.length || e.day < 0 || e.day > 6) return false;
        if (e.uses.some((u) => e.day > lastDay(u.inventory_item_id))) return false; // never past recorded expiry
        return !containsAllergen([e.dish, ...e.recipe.extra].join(" "), allergies);
      });
    }

    let entries: Entry[] = []; let source: "ai" | "curated" = "ai"; let aiError: string | null = null;
    try {
      const ctx = scored.map((s) => ({ id: s.item.id, name: s.item.name, type: s.item.sub_category, quantity: Number(s.item.quantity), unit: s.item.unit, risk_score: s.risk.score, last_allowed_day: s.days === null ? 6 : Math.min(6, s.days) }));
      const out = await callAi({
        instructions: `Plan 7 days (day 0 = today) of Indian home meals (lunch and dinner, breakfast optional) that use up the inventory. Schedule the highest risk_score items and leafy greens on the earliest days, soft vegetables next, root vegetables last. NEVER schedule an item on a day later than its last_allowed_day. Use only given items plus staples; list other needed ingredients in extra. use_amount in the item's unit, total per item never more than quantity. Household servings: ${servings}. Diet: ${diet.join(", ") || "none"}. Strictly avoid allergens: ${allergies.join(", ") || "none"}. reason = one short line, e.g. "Palak expires soonest, so cook it first". prepare_by like "1:00 PM". Never claim food is safe.`,
        input: JSON.stringify({ inventory: ctx }),
        schema: { name: "week_plan", schema: { type: "object", additionalProperties: false, required: ["entries"], properties: { entries: { type: "array", items: { type: "object", additionalProperties: false,
          required: ["day", "slot", "dish", "uses", "minutes", "steps", "prepare_by", "reason", "extra"],
          properties: { day: { type: "integer" }, slot: { type: "string", enum: ["breakfast", "lunch", "dinner"] }, dish: { type: "string" },
            uses: { type: "array", items: { type: "object", additionalProperties: false, required: ["inventory_item_id", "use_amount"], properties: { inventory_item_id: { type: "string" }, use_amount: { type: "number" } } } },
            minutes: { type: "integer" }, steps: { type: "array", items: { type: "string" } }, prepare_by: { type: "string" }, reason: { type: "string" }, extra: { type: "array", items: { type: "string" } } } } } } } },
      });
      const raw = (JSON.parse(out).entries ?? []) as any[];
      entries = validate(raw.slice(0, 21).map((r) => ({ day: Number(r.day), slot: r.slot, dish: String(r.dish).slice(0, 80), uses: r.uses ?? [], recipe: { minutes: Number(r.minutes) || 30, steps: (r.steps ?? []).map(String).slice(0, 12), prepare_by: String(r.prepare_by ?? ""), reason: String(r.reason ?? "").slice(0, 160), extra: (r.extra ?? []).map(String).slice(0, 10) } })));
      if (!entries.length) throw new AiUnavailableError("AI plan failed safety checks");
    } catch (e) {
      source = "curated"; aiError = errMsg(e);
      const { data: lib } = await sb.from("recipes").select("*");
      const recipes = (lib ?? []).filter((r: any) => !containsAllergen([...(r.allergens as string[]), ...(r.ingredients as any[]).map((i) => i.name)].join(" "), allergies)
        && diet.every((d) => !/veg/i.test(d) || (r.diets as string[]).some((x) => x.toLowerCase().includes(d.toLowerCase()))));
      const matches = (r: any, it: FoodItem) => (r.key_ingredients as string[]).some((k) => { const n = it.name.toLowerCase(); return n.includes(k.toLowerCase()) || k.toLowerCase().includes(n.split(/[\s(]/)[0]); });
      const used = new Set<string>(); let slot = 0;
      for (const s of scored) {
        if (used.has(s.item.id) || slot >= 14) continue;
        const r = recipes.find((x: any) => matches(x, s.item));
        if (!r) continue;
        const day = Math.floor(slot / 2);
        if (day > lastDay(s.item.id)) continue;
        const group = scored.filter((o) => !used.has(o.item.id) && matches(r, o.item) && day <= lastDay(o.item.id));
        group.forEach((g) => used.add(g.item.id));
        const d0 = s.days;
        entries.push({ day, slot: slot % 2 === 0 ? "lunch" : "dinner", dish: r.title, uses: group.map((g) => ({ inventory_item_id: g.item.id, name: g.item.name, unit: g.item.unit, use_amount: Number(g.item.quantity) })),
          recipe: { minutes: r.minutes, steps: r.steps as string[], prepare_by: slot % 2 === 0 ? "1:00 PM" : "8:00 PM", reason: `${s.item.name} ${d0 === null ? "has no date but is high on the risk list" : d0 <= 1 ? "expires soonest, so cook it first" : `keeps ${d0} more day(s)`}`, extra: (r.ingredients as { name: string }[]).map((i) => i.name).filter((n) => !group.some((g) => n.toLowerCase().includes(g.item.name.toLowerCase().split(/[\s(]/)[0]))).slice(0, 8) } });
        slot++;
      }
      entries = validate(entries);
    }

    await sb.from("meal_plan").delete().eq("status", "planned").gte("plan_date", data.today);
    if (entries.length) {
      const { error } = await sb.from("meal_plan").insert(entries.map((e) => ({ user_id: context.userId, plan_date: addDays(data.today, e.day), meal_slot: e.slot, dish_name: e.dish, items_used: e.uses as never, recipe_json: { ...e.recipe, source } as never })));
      if (error) throw new Error(error.message);
    }
    return { source, count: entries.length, excluded, aiError };
  });
