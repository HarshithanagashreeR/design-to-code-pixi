import { useQuery } from "@tanstack/react-query";
import { supabase, check } from "@/lib/api";
import type { PlanUse, PlanRecipe } from "@/lib/plan.functions";

export type MealRow = { id: string; plan_date: string; meal_slot: "breakfast" | "lunch" | "dinner"; dish_name: string; items_used: PlanUse[]; status: "planned" | "cooked" | "skipped"; recipe_json: PlanRecipe & { source?: string } };
export const localToday = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
export const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export function useMealPlan() {
  return useQuery({ queryKey: ["meal-plan"], queryFn: async () => check(await supabase.from("meal_plan").select("*").gte("plan_date", addDays(localToday(), -1)).order("plan_date").order("meal_slot")) as unknown as MealRow[] });
}
import { fmtQty } from "@/lib/domain";
import type { GeneratedRecipe } from "@/lib/ai.functions";
/** Turns a planned meal into the recipe shape used by cooking mode and the "mark ingredients used" dialog. */
export function mealToRecipe(row: MealRow): GeneratedRecipe {
  return { title: row.dish_name, description: row.recipe_json.reason ?? "", minutes: row.recipe_json.minutes, servings: 2, steps: row.recipe_json.steps ?? [], uses_up: row.items_used.map((u) => u.name), safety_note: "Plan based on typical shelf life and your recorded dates, not a food-safety test.",
    ingredients: [...row.items_used.map((u) => ({ name: u.name, quantity: fmtQty(u.use_amount, u.unit), inventory_item_id: u.inventory_item_id, use_amount: u.use_amount })), ...(row.recipe_json.extra ?? []).map((e) => ({ name: e, quantity: "" }))] } as GeneratedRecipe;
}
