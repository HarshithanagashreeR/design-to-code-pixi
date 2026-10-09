import { useQuery } from "@tanstack/react-query";
import { supabase, check } from "@/lib/api";
import type { PlanUse, PlanRecipe } from "@/lib/plan.functions";

export type MealRow = { id: string; plan_date: string; meal_slot: "breakfast" | "lunch" | "dinner"; dish_name: string; items_used: PlanUse[]; status: "planned" | "cooked" | "skipped"; recipe_json: PlanRecipe & { source?: string } };
export const localToday = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
export const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export function useMealPlan() {
  return useQuery({ queryKey: ["meal-plan"], queryFn: async () => check(await supabase.from("meal_plan").select("*").gte("plan_date", addDays(localToday(), -1)).order("plan_date").order("meal_slot")) as unknown as MealRow[] });
}
