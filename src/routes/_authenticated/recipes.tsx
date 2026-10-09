import bannerImg from "@/assets/recipes-banner.jpg";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChefHat, Loader2, Heart, Clock, Users, Trash2, CheckCheck, ShieldAlert } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { RiskBadge } from "@/components/RiskBadge";
import { useItems, usePrefs, useSavedRecipes, supabase, uid } from "@/lib/api";
import { rankItems, prefsWeights, fmtQty } from "@/lib/domain";
import { generateRecipes, type GeneratedRecipe } from "@/lib/ai.functions";
import { RecipeCard, CookDialog, MyVideos } from "@/components/RecipeCards";
import { CookingMode } from "@/components/CookingMode";
import { mealToRecipe, type MealRow } from "@/lib/meal-plan";

export const Route = createFileRoute("/_authenticated/recipes")({
  head: () => ({ meta: [{ title: "Recipe Assistant — WasteWise AI" }, { name: "description", content: "Recipes from your inventory that use at-risk food first." }, { property: "og:title", content: "Recipe Assistant — WasteWise AI" }, { property: "og:description", content: "Recipes from your inventory that use at-risk food first." }] }),
  validateSearch: (s: Record<string, unknown>): { plan?: string } => (typeof s.plan === "string" ? { plan: s.plan } : {}),
  component: Recipes,
});

function Recipes() {
  const items = useItems(); const prefs = usePrefs(); const saved = useSavedRecipes(); const qc = useQueryClient();
  const gen = useServerFn(generateRecipes);
  const ranked = useMemo(() => rankItems(items.data ?? [], prefsWeights(prefs.data)).filter((r) => r.risk.status !== "Expired"), [items.data, prefs.data]);
  const [sel, setSel] = useState<string[]>([]);
  const [diet, setDiet] = useState(""); const [allergies, setAllergies] = useState(""); const [minutes, setMinutes] = useState(30); const [cuisine, setCuisine] = useState("Any"); const [servings, setServings] = useState(2);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof generateRecipes>> | null>(null);
  const [cook, setCook] = useState<GeneratedRecipe | null>(null);
  const [cooking, setCooking] = useState<GeneratedRecipe | null>(null);
  const { plan } = Route.useSearch(); const navigate = Route.useNavigate();
  const [planRow, setPlanRow] = useState<MealRow | null>(null);
  useEffect(() => {
    if (!plan) return;
    supabase.from("meal_plan").select("*").eq("id", plan).maybeSingle().then(({ data, error }) => {
      if (error || !data) { toast.error("Couldn't find that planned meal."); return; }
      const row = data as unknown as MealRow; setPlanRow(row); setCooking(mealToRecipe(row));
    });
  }, [plan]);
  async function planCooked() {
    if (!planRow) return;
    await supabase.from("meal_plan").update({ status: "cooked" }).eq("id", planRow.id);
    qc.invalidateQueries({ queryKey: ["meal-plan"] }); setPlanRow(null); navigate({ search: {} });
  }

  useEffect(() => {
    if (prefs.data) { setAllergies(prefs.data.allergies.join(", ")); setDiet(prefs.data.dietary.join(", ")); }
  }, [prefs.data]);
  useEffect(() => { if (ranked.length && sel.length === 0) setSel(ranked.filter((r) => r.risk.status === "Urgent" || r.risk.status === "Use Soon").slice(0, 5).map((r) => r.item.id)); }, [ranked]); // eslint-disable-line react-hooks/exhaustive-deps

  async function run() {
    setBusy(true);
    try {
      const r = await gen({ data: { itemIds: sel, diet, allergies: allergies.split(",").map((s) => s.trim()).filter(Boolean), minutes, cuisine: cuisine || "Any", servings } });
      setResult(r);
      if (r.recipes.length === 0) toast.message("No matching recipes — try selecting different ingredients.");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function save(r: GeneratedRecipe, source: string) {
    try {
      const { error } = await supabase.from("saved_recipes").insert({ user_id: await uid(), title: r.title, data: r as never, source: source === "ai" ? "ai" : "curated" });
      if (error) throw error; toast.success("Saved to favourites"); qc.invalidateQueries({ queryKey: ["saved"] });
    } catch (e) { toast.error((e as Error).message); }
  }
  async function unsave(id: string) {
    const { error } = await supabase.from("saved_recipes").delete().eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["saved"] });
  }

  return (
    <div className="fade-up">
      <div className="relative mb-6 overflow-hidden rounded-2xl border">
        <img src={bannerImg} alt="Indian dal, paneer curry, rotis and spices on a stone table" width={1600} height={640} className="h-40 w-full object-cover object-right sm:h-48" />
        <div className="absolute inset-0 flex flex-col justify-center bg-gradient-to-r from-card via-card/90 to-transparent p-5 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Cook what you have</p>
          <h1 className="mt-1 font-display text-2xl leading-tight sm:text-3xl">Recipe Assistant</h1>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Cook with what you have. At-risk ingredients come first; expired items and your allergens are always excluded.</p>
        </div>
      </div>
      <Tabs defaultValue="generate">
        <TabsList><TabsTrigger value="generate">Generate</TabsTrigger><TabsTrigger value="saved">Saved ({saved.data?.length ?? 0})</TabsTrigger><TabsTrigger value="videos">My videos</TabsTrigger></TabsList>
        <TabsContent value="generate" className="mt-4">
          <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
            <aside className="surface h-fit space-y-4 p-5">
              <div>
                <p className="text-sm font-semibold">Ingredients to use</p>
                <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
                  {ranked.length === 0 && <li className="text-sm text-muted-foreground">No usable inventory.</li>}
                  {ranked.map(({ item, risk }) => (
                    <li key={item.id}><label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                      <input type="checkbox" checked={sel.includes(item.id)} onChange={(e) => setSel((s) => e.target.checked ? [...s, item.id] : s.filter((x) => x !== item.id))} />
                      <span className="min-w-0 flex-1 truncate">{item.name}</span><RiskBadge status={risk.status} />
                    </label></li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5"><Label htmlFor="diet">Dietary preference</Label><Input id="diet" value={diet} onChange={(e) => setDiet(e.target.value)} placeholder="e.g. vegetarian" /></div>
              <div className="space-y-1.5"><Label htmlFor="al">Allergies (comma separated)</Label><Input id="al" value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="e.g. nuts, gluten" /></div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1.5"><Label htmlFor="mi">Minutes</Label><Input id="mi" type="number" min={5} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value) || 30)} /></div>
                <div className="space-y-1.5"><Label htmlFor="se">Servings</Label><Input id="se" type="number" min={1} max={20} value={servings} onChange={(e) => setServings(Number(e.target.value) || 2)} /></div>
                <div className="space-y-1.5"><Label htmlFor="cu">Cuisine</Label><Input id="cu" value={cuisine} onChange={(e) => setCuisine(e.target.value)} /></div>
              </div>
              <Button className="w-full" onClick={run} disabled={busy || ranked.length === 0}>{busy ? <Loader2 className="animate-spin" /> : <ChefHat />}{busy ? "Creating recipes…" : "Generate recipes"}</Button>
            </aside>
            <section>
              {!result && !busy && <EmptyState icon={ChefHat} title="Pick ingredients and generate" text="We pre-selected your most urgent items. Recipes will show exactly which ingredients they use up." />}
              {busy && <div className="surface flex items-center gap-3 p-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Building recipes from your inventory…</div>}
              {result && !busy && (
                <div className="space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Source: <span className="font-semibold">{result.source === "ai" ? "Live AI" : "Offline fallback"}</span>
                    {result.removedForAllergy > 0 && ` · ${result.removedForAllergy} recipe(s) removed for allergens`}
                    {result.excludedExpired.length > 0 && ` · Excluded expired: ${result.excludedExpired.join(", ")}`}
                  </p>
                  {result.recipes.map((r, i) => <RecipeCard key={i} r={r} onSave={() => save(r, result.source)} onCook={() => setCook(r)} onStart={() => setCooking(r)} />)}
                </div>
              )}
            </section>
          </div>
        </TabsContent>
        <TabsContent value="videos" className="mt-4"><MyVideos /></TabsContent>
        <TabsContent value="saved" className="mt-4">
          {(saved.data ?? []).length === 0 ? <EmptyState icon={Heart} title="No saved recipes yet" text="Save recipes you like to cook them again." /> :
            <div className="space-y-4">{saved.data!.map((s) => <RecipeCard key={s.id} r={s.data as unknown as GeneratedRecipe} onCook={() => setCook(s.data as unknown as GeneratedRecipe)} onRemove={() => unsave(s.id)} onStart={() => setCooking(s.data as unknown as GeneratedRecipe)} videos />)}</div>}
        </TabsContent>
      </Tabs>
      <CookingMode recipe={cooking} onClose={() => { setCooking(null); if (plan && !cook) navigate({ search: {} }); }} onFinish={() => setCook(cooking)} />
      <CookDialog recipe={cook} onClose={() => setCook(null)} onDone={planRow ? planCooked : undefined} />
    </div>
  );
}

