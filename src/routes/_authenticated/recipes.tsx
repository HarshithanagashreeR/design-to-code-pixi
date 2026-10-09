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

export const Route = createFileRoute("/_authenticated/recipes")({
  head: () => ({ meta: [{ title: "Recipe Assistant — WasteWise AI" }, { name: "description", content: "Recipes from your inventory that use at-risk food first." }, { property: "og:title", content: "Recipe Assistant — WasteWise AI" }, { property: "og:description", content: "Recipes from your inventory that use at-risk food first." }] }),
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
      <PageHeader title="Recipe Assistant" subtitle="Cook with what you have. At-risk ingredients come first; expired items and your allergens are always excluded." />
      <Tabs defaultValue="generate">
        <TabsList><TabsTrigger value="generate">Generate</TabsTrigger><TabsTrigger value="saved">Saved ({saved.data?.length ?? 0})</TabsTrigger></TabsList>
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
                  {result.recipes.map((r, i) => <RecipeCard key={i} r={r} onSave={() => save(r, result.source)} onCook={() => setCook(r)} />)}
                </div>
              )}
            </section>
          </div>
        </TabsContent>
        <TabsContent value="saved" className="mt-4">
          {(saved.data ?? []).length === 0 ? <EmptyState icon={Heart} title="No saved recipes yet" text="Save recipes you like to cook them again." /> :
            <div className="space-y-4">{saved.data!.map((s) => <RecipeCard key={s.id} r={s.data as unknown as GeneratedRecipe} onCook={() => setCook(s.data as unknown as GeneratedRecipe)} onRemove={() => unsave(s.id)} />)}</div>}
        </TabsContent>
      </Tabs>
      <CookDialog recipe={cook} onClose={() => setCook(null)} />
    </div>
  );
}

function RecipeCard({ r, onSave, onCook, onRemove }: { r: GeneratedRecipe; onSave?: () => void; onCook: () => void; onRemove?: () => void }) {
  return (
    <article className="surface p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0"><h3 className="font-display text-xl">{r.title}</h3><p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
          <p className="mt-2 flex gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1"><Clock className="h-3 w-3" />{r.minutes} min</span><span className="flex items-center gap-1"><Users className="h-3 w-3" />{r.servings} servings</span></p></div>
        <div className="flex shrink-0 gap-2">
          {onSave && <Button size="sm" variant="outline" onClick={onSave}><Heart />Save</Button>}
          {onRemove && <Button size="sm" variant="ghost" onClick={onRemove} aria-label="Remove"><Trash2 /></Button>}
          <Button size="sm" onClick={onCook}><CheckCheck />I cooked this</Button>
        </div>
      </div>
      {r.uses_up.length > 0 && <p className="mt-3 text-sm"><span className="font-semibold text-primary">Helps use up:</span> {r.uses_up.join(", ")}</p>}
      <div className="mt-4 grid gap-5 md:grid-cols-[1fr_1.4fr]">
        <div><p className="text-sm font-semibold">Ingredients</p><ul className="mt-2 space-y-1 text-sm">{r.ingredients.map((i, k) => <li key={k} className="flex justify-between gap-2"><span className={i.inventory_item_id ? "font-medium" : "text-muted-foreground"}>{i.name}{i.inventory_item_id && " •"}</span><span className="text-muted-foreground">{i.quantity}</span></li>)}</ul><p className="mt-1 text-[11px] text-muted-foreground">• from your inventory</p></div>
        <div><p className="text-sm font-semibold">Steps</p><ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm">{r.steps.map((s, k) => <li key={k}>{s}</li>)}</ol></div>
      </div>
      {r.safety_note && <p className="mt-4 flex gap-1.5 text-xs text-warning-foreground"><ShieldAlert className="h-3.5 w-3.5 shrink-0" />{r.safety_note}</p>}
    </article>
  );
}

function CookDialog({ recipe, onClose }: { recipe: GeneratedRecipe | null; onClose: () => void }) {
  const items = useItems(); const qc = useQueryClient();
  const linked = useMemo(() => (recipe?.ingredients ?? []).filter((i) => i.inventory_item_id).map((i) => ({ ing: i, item: (items.data ?? []).find((x) => x.id === i.inventory_item_id && x.status === "active") })).filter((x) => x.item), [recipe, items.data]);
  const [amt, setAmt] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  useEffect(() => { const a: Record<string, string> = {}; linked.forEach(({ ing, item }) => { a[item!.id] = ing.use_amount != null ? String(ing.use_amount) : ""; }); setAmt(a); }, [linked]);
  async function go() {
    setBusy(true);
    try {
      const lines = linked.map(({ item }) => ({ item: item!.id, qty: Number(amt[item!.id]) })).filter((l) => l.qty > 0);
      for (const { item } of linked) { const v = Number(amt[item!.id]); if (v > Number(item!.quantity)) throw new Error(`${item!.name}: only ${fmtQty(item!.quantity, item!.unit)} available`); }
      let n = 0;
      if (lines.length) { const { data, error } = await supabase.rpc("cook_recipe", { _title: recipe!.title, _lines: lines as never }); if (error) throw error; n = Number(data); }
      await qc.invalidateQueries();
      toast.success(n ? `Updated ${n} inventory item(s)` : "Nothing to update"); onClose();
    } catch (e) { toast.error((e as Error).message); await qc.invalidateQueries(); } finally { setBusy(false); }
  }
  return (
    <Dialog open={!!recipe} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Mark ingredients as used</DialogTitle><DialogDescription>Confirm how much of each inventory item you used for “{recipe?.title}”.</DialogDescription></DialogHeader>
        {linked.length === 0 ? <p className="text-sm text-muted-foreground">This recipe isn't linked to active inventory items.</p> : (
          <ul className="space-y-3">{linked.map(({ item }) => (
            <li key={item!.id} className="grid grid-cols-[1fr_110px] items-center gap-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{item!.name}</p><p className="text-xs text-muted-foreground">{fmtQty(item!.quantity, item!.unit)} available</p></div>
              <Input type="number" step="any" min={0} max={Number(item!.quantity)} aria-label={`Amount of ${item!.name} in ${item!.unit}`} value={amt[item!.id] ?? ""} placeholder={item!.unit} onChange={(e) => setAmt((a) => ({ ...a, [item!.id]: e.target.value }))} /></li>
          ))}</ul>
        )}
        <DialogFooter><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={go} disabled={busy || linked.length === 0}>Update inventory</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
