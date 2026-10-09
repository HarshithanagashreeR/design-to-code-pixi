import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AiUnavailableError } from "./ai-gateway";
import { callAi } from "./gemini";
import { rankItems, prefsWeights, containsAllergen, fmtQty, daysUntil, CATEGORY_LABEL, SUB_CATEGORIES, defaultSubCategory, type FoodItem } from "./domain";
const SUBS = new Set<string>(SUB_CATEGORIES);

function errMsg(e: unknown) {
  if (e instanceof AiUnavailableError) return e.message;
  console.error("[ai] unexpected", e);
  return "AI service unavailable";
}

async function loadContext(supabase: any) {
  const [{ data: items }, { data: prefs }] = await Promise.all([
    supabase.from("food_items").select("*").eq("status", "active"),
    supabase.from("user_preferences").select("*").maybeSingle(),
  ]);
  return { items: (items ?? []) as FoodItem[], prefs };
}

/* ---------------- Inventory optimization ---------------- */
export const optimizeInventory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { items, prefs } = await loadContext(context.supabase);
    const ranked = rankItems(items, prefsWeights(prefs));
    const plan = ranked.filter((r) => r.risk.status !== "Fresh").slice(0, 10).map((r) => ({
      item_id: r.item.id, name: r.item.name, quantity: fmtQty(r.item.quantity, r.item.unit),
      score: r.risk.score, status: r.risk.status, action: r.risk.action, action_label: r.risk.actionLabel,
      reasons: r.risk.factors.map((f) => f.label), benefit: r.risk.benefit, safety: r.risk.safety, ai_note: null as string | null,
    }));
    if (plan.length === 0) return { source: "rules" as const, summary: "Nothing at risk right now. Your inventory looks healthy.", plan, aiError: null };
    try {
      const out = await callAi({
        instructions: "You are WasteWise AI, a food-waste prevention coach. You receive a rule-engine plan. Do NOT change actions, scores, or safety guidance and never invent items. Write a 2-sentence overall summary and, per item, a short practical tip (max 25 words) consistent with the given action. Never claim food is safe to eat; expired items must not be eaten or donated.",
        input: JSON.stringify({ household_size: null, plan: plan.map(({ item_id, name, quantity, status, action_label, reasons, safety }) => ({ item_id, name, quantity, status, action_label, reasons, safety })) }),
        schema: { name: "plan_notes", schema: {
          type: "object", additionalProperties: false, required: ["summary", "notes"],
          properties: { summary: { type: "string" }, notes: { type: "array", items: { type: "object", additionalProperties: false, required: ["item_id", "tip"], properties: { item_id: { type: "string" }, tip: { type: "string" } } } } },
        } },
      });
      const parsed = JSON.parse(out) as { summary: string; notes: { item_id: string; tip: string }[] };
      const byId = new Map(parsed.notes.map((n) => [n.item_id, n.tip]));
      for (const p of plan) p.ai_note = byId.get(p.item_id) ?? null; // ignore any ids not in inventory
      return { source: "ai" as const, summary: parsed.summary, plan, aiError: null };
    } catch (e) {
      const urgent = plan.filter((p) => p.status === "Urgent" || p.status === "Expired").length;
      return { source: "rules" as const, summary: `${plan.length} item(s) need attention, ${urgent} urgently. Start from the top of the list.`, plan, aiError: errMsg(e) };
    }
  });

/* ---------------- Recipes ---------------- */
const recipeInput = z.object({
  itemIds: z.array(z.string().uuid()).max(20),
  diet: z.string().max(80).default(""),
  allergies: z.array(z.string().max(40)).max(15).default([]),
  minutes: z.number().int().min(5).max(240).default(30),
  cuisine: z.string().max(40).default("Any"),
  servings: z.number().int().min(1).max(20).default(2),
});

export type GeneratedRecipe = {
  title: string; description: string; minutes: number; servings: number;
  ingredients: { name: string; quantity: string; inventory_item_id: string | null; use_amount: number | null }[];
  steps: string[]; uses_up: string[]; safety_note: string;
};

export const generateRecipes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => recipeInput.parse(d))
  .handler(async ({ data, context }) => {
    const { items, prefs } = await loadContext(context.supabase);
    const allergies = Array.from(new Set([...(prefs?.allergies ?? []), ...data.allergies])).filter(Boolean);
    // Hard safety rule: expired items are never offered to recipes
    const usable = items.filter((i) => { const d = daysUntil(i.expiry_date); return (d === null || d >= 0) && (i as any).visual_condition !== "visible_spoilage" && !containsAllergen(i.name + " " + i.category, allergies); });
    const excludedExpired = items.filter((i) => !usable.includes(i)).map((i) => i.name);
    const ranked = rankItems(usable, prefsWeights(prefs));
    const chosen = data.itemIds.length ? ranked.filter((r) => data.itemIds.includes(r.item.id)) : ranked.slice(0, 8);
    const ctx = chosen.map((r) => ({ id: r.item.id, name: r.item.name, quantity: Number(r.item.quantity), unit: r.item.unit, category: r.item.category, status: r.risk.status }));
    const validIds = new Set(usable.map((i) => i.id));

    const filterSafe = (rs: GeneratedRecipe[]) => rs.filter((r) => !containsAllergen(r.ingredients.map((i) => i.name).join(" ") + " " + r.title, allergies));

    try {
      if (ctx.length === 0) throw new AiUnavailableError("No usable inventory selected");
      const out = await callAi({
        
        instructions: `You create home recipes that prioritise ingredients marked Urgent or Use Soon. Use ONLY inventory items provided plus common pantry staples (salt, oil, spices, water). Strictly exclude these allergens and anything containing them: ${allergies.join(", ") || "none"}. Diet: ${data.diet || "none"}. Max ${data.minutes} minutes, ${data.servings} servings, cuisine: ${data.cuisine}. For inventory ingredients set inventory_item_id to the given id and use_amount to the amount used in the item's own unit (never more than available); for staples set both null. Include proper food-safety steps (cooking temps, reheating). Return 3 to 5 Indian-friendly recipes.`,
        input: JSON.stringify({ inventory: ctx }),
        schema: { name: "recipes", schema: {
          type: "object", additionalProperties: false, required: ["recipes"],
          properties: { recipes: { type: "array", items: { type: "object", additionalProperties: false,
            required: ["title", "description", "minutes", "servings", "ingredients", "steps", "uses_up", "safety_note"],
            properties: {
              title: { type: "string" }, description: { type: "string" }, minutes: { type: "integer" }, servings: { type: "integer" },
              ingredients: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "quantity", "inventory_item_id", "use_amount"],
                properties: { name: { type: "string" }, quantity: { type: "string" }, inventory_item_id: { type: ["string", "null"] }, use_amount: { type: ["number", "null"] } } } },
              steps: { type: "array", items: { type: "string" } }, uses_up: { type: "array", items: { type: "string" } }, safety_note: { type: "string" },
            } } } },
        } },
      });
      const parsed = JSON.parse(out) as { recipes: GeneratedRecipe[] };
      const itemMap = new Map(usable.map((i) => [i.id, i]));
      for (const r of parsed.recipes) for (const ing of r.ingredients) {
        if (ing.inventory_item_id && !validIds.has(ing.inventory_item_id)) { ing.inventory_item_id = null; ing.use_amount = null; }
        const it = ing.inventory_item_id ? itemMap.get(ing.inventory_item_id) : null;
        if (it && ing.use_amount != null) ing.use_amount = Math.max(0, Math.min(Number(it.quantity), ing.use_amount));
      }
      const safe = filterSafe(parsed.recipes);
      return { source: "ai" as const, recipes: safe, removedForAllergy: parsed.recipes.length - safe.length, excludedExpired, aiError: null };
    } catch (e) {
      const { data: lib } = await context.supabase.from("recipes").select("*");
      const names = ctx.map((c) => c.name.toLowerCase());
      const scored = (lib ?? []).map((r: any) => {
        const hits = (r.key_ingredients as string[]).filter((k) => names.some((n) => n.includes(k) || k.includes(n.split(" ").pop() ?? "")));
        return { r, hits };
      }).filter((x: any) => x.hits.length > 0 && !containsAllergen([...(x.r.allergens as string[]), ...(x.r.ingredients as any[]).map((i) => i.name)].join(" "), allergies) && x.r.minutes <= Math.max(data.minutes, 15))
        .sort((a: any, b: any) => b.hits.length - a.hits.length).slice(0, 5);
      const recipes: GeneratedRecipe[] = scored.map(({ r, hits }: any) => ({
        title: r.title, description: r.description, minutes: r.minutes, servings: r.servings,
        ingredients: (r.ingredients as { name: string; quantity: string }[]).map((i) => {
          const match = chosen.find((c) => i.name.toLowerCase().includes(c.item.name.toLowerCase().split(" ").pop()!) || c.item.name.toLowerCase().includes(i.name.toLowerCase().split(" ")[0]));
          return { name: i.name, quantity: i.quantity, inventory_item_id: match?.item.id ?? null, use_amount: null };
        }),
        steps: r.steps as string[], uses_up: hits, safety_note: "Curated recipe. Inspect ingredients before cooking.",
      }));
      return { source: "curated" as const, recipes, removedForAllergy: 0, excludedExpired, aiError: errMsg(e) };
    }
  });

/* ---------------- Assistant ---------------- */
const chatInput = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) })).min(1).max(30),
});

const FALLBACK: { keys: string[]; answer: string }[] = [
  { keys: ["store", "storage", "fridge", "freez"], answer: "Storage basics: keep the fridge at or below 5°C; store raw meat on the bottom shelf; freeze bread, cooked rice portions and ripe bananas before they turn; keep potatoes and onions apart in a cool dark place; refrigerate leftovers within 1 hour of cooking." },
  { keys: ["donat", "share", "rescue"], answer: "Donation eligibility: share only food that is within its date, stored correctly, sealed or hygienically packed, and labelled with allergens. Never donate food past a use-by date, and only share cooked food that was chilled quickly and is within 24 hours. Use the Food Rescue page to list it." },
  { keys: ["plan", "meal", "week"], answer: "Meal planning tip: build the next 3 dinners around your Urgent and Use Soon items (see the Optimize page), then shop only for what's missing. Cook once, eat twice: double a recipe and freeze a portion." },
  { keys: ["shop", "buy", "grocer"], answer: "Sustainable shopping: check your inventory before shopping, buy loose produce in the amount you need, prefer 'imperfect' produce, and choose longer-dated items only if you'll use them later." },
  { keys: ["impact", "co2", "carbon", "emission"], answer: "Your impact is calculated from recorded events only: food used before expiry plus completed donations. Emissions avoided are an estimate (kg saved × an emission factor you can change in Settings), not a measurement." },
];

export const askAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => chatInput.parse(d))
  .handler(async ({ data, context }) => {
    const { items, prefs } = await loadContext(context.supabase);
    const share = prefs?.share_inventory_with_ai !== false;
    const ranked = rankItems(items, prefsWeights(prefs)).slice(0, 25);
    const inv = share ? ranked.map((r) => `${r.item.name} — ${fmtQty(r.item.quantity, r.item.unit)}, ${CATEGORY_LABEL[r.item.category]}, ${r.item.storage}, ${r.risk.status} (risk ${r.risk.score}${r.risk.days !== null ? `, ${r.risk.days}d left` : ", no date"})`).join("\n") : "(user has not shared inventory)";
    try {
      const reply = await callAi({
        
        instructions: `You are EcoBite AI, WasteWise's sustainability assistant. Help reduce food waste: using inventory, safe storage, meal planning, donation eligibility, sustainable shopping, understanding impact. Be concise (under 180 words), practical, use short bullet points. Briefly explain reasoning. Never claim a food is safe based on dates; advise inspection and official guidance for safety. Never suggest eating or donating expired perishable food. Only reference inventory items listed below. If your reply suggests specific cooked dishes, finish with one extra last line exactly in the form VIDEO_DISHES: Dish One | Dish Two (max 2 plain dish names, no other text on that line); otherwise omit it.\nUser allergies: ${(prefs?.allergies ?? []).join(", ") || "none"}; diet: ${(prefs?.dietary ?? []).join(", ") || "none"}.\nCurrent inventory (ranked by waste risk):\n${inv}`,
        input: data.messages.map((m) => ({ role: m.role, content: m.content })),
      });
      const m = /\n?\s*VIDEO_DISHES:\s*(.+)\s*$/i.exec(reply);
      const dishes = m ? m[1].split("|").map((x) => x.replace(/[*`_]/g, "").trim()).filter((x) => x.length >= 2 && x.length <= 80).slice(0, 2) : [];
      return { source: "ai" as const, reply: m ? reply.slice(0, m.index).trim() : reply, dishes, aiError: null };
    } catch (e) {
      const q = data.messages[data.messages.length - 1].content.toLowerCase();
      const hit = FALLBACK.find((f) => f.keys.some((k) => q.includes(k)));
      const top = ranked.filter((r) => r.risk.status !== "Fresh").slice(0, 3).map((r) => `• ${r.item.name}: ${r.risk.actionLabel}`).join("\n");
      const reply = (hit?.answer ?? "Here's what I'd focus on from your inventory right now:") + (share && top ? `\n\nTop priorities:\n${top}` : "");
      return { source: "fallback" as const, reply, dishes: [] as string[], aiError: errMsg(e) };
    }
  });

/* ---------------- Image / receipt scan ---------------- */
const img = z.string().max(7_000_000).regex(/^data:image\/(png|jpeg|jpg|webp);base64,/, "Only PNG, JPEG or WebP images are accepted");
const scanInput = z.object({
  images: z.array(img).min(1).max(4),
  kind: z.enum(["photo", "receipt"]),
  focus: z.string().max(80).optional(),
});

export type ScanDate = { found: boolean; ambiguous: boolean; type: "expiry" | "best_before" | "use_by" | "mfg"; value: string | null; raw_text: string; confidence: number; calculated: boolean };
export type VisualStatus = "looks_fresh" | "showing_aging" | "visible_spoilage" | "cannot_tell";
export type ScanItem = {
  name: string; category: string; sub_category: string; quantity: number; unit: string; confidence: number; alternatives: string[];
  visual_condition: { status: VisualStatus; observations: string[]; confidence: number };
  printed_date: ScanDate; shelf_life_hint: { min_days: number; max_days: number; storage: string; storage_tip: string; source: "typical" } | null;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
function validIso(v: string | null) { if (!v || !ISO.test(v)) return null; const d = new Date(v + "T00:00:00Z"); return isNaN(+d) ? null : v; }
/** Numeric dates like 05/06/25 where both parts are ≤12 and differ can't be resolved without the user. */
function isAmbiguous(raw: string) {
  const m = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/.exec(raw);
  if (!m) return false;
  const a = +m[1], b = +m[2];
  return a <= 12 && b <= 12 && a !== b;
}
function addMonthsDays(iso: string, months: number, days: number) {
  const d = new Date(iso + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + months); d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const SPOIL_WORDS = /\b(mou?ld|fuzz|slim|rot|rotten|decay|maggot|fungus|fungal)\b/i;

export const scanFoodImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => scanInput.parse(d))
  .handler(async ({ data, context }) => {
    // Adaptive learning: the user's 20 most recent corrections become few-shot hints
    const { data: corr } = await context.supabase.from("scan_corrections").select("detected_name, corrected_name, field").order("created_at", { ascending: false }).limit(20);
    const fewShot = (corr ?? []).map((c: any) => `- Previously you labeled "${c.detected_name}"${c.field === "category" ? " with a category" : ""}; the user corrected it to "${c.corrected_name}".`).join("\n");
    try {
      const out = await callAi({
        instructions: [
          "You read food photos and grocery receipts for an Indian kitchen inventory app.",
          "Identify Indian vegetables, fruits and groceries accurately (bhindi/okra, lauki/bottle gourd, brinjal/baingan, tindora/ivy gourd, methi/fenugreek, palak/spinach, capsicum/shimla mirch, tomato/tamatar, onion/pyaz, potato/aloo, carrot/gajar, cauliflower/gobi, etc.). Name items as 'Local (English)' e.g. 'Bhindi (Okra)'.",
          "List each distinct item separately. Several images may show the same item — merge them. Never invent items that are not visible. If uncertain, give low confidence and exactly 2 alternative guesses in alternatives; otherwise alternatives=[].",
          "Quantity is only an estimate.",
          "visual_condition: judge ONLY from visible cues. observations = short plain-language cues (e.g. 'firm skin', 'wilting leaves', 'dark soft spots', 'white fuzzy patches'). If mold, sliminess or strong rot is visible, status='visible_spoilage'. If lighting/angle/packaging prevents judging, status='cannot_tell'. Never say an item is safe or unsafe.",
          "printed_date: set found=true ONLY if a date is clearly legible printed on packaging. Copy the exact characters into raw_text. Indian labels are usually DD/MM/YYYY; give value as YYYY-MM-DD. If blurry or unclear, found=false and value=null.",
          "If only a manufacture (MFG/PKD) date is printed, type='mfg', value = that date, and fill shelf_life_months/shelf_life_days from a legible 'best before X months' statement, else 0.",
          "Never invent a date. shelf_life_hint: typical range in days for the item in its likely storage, plus a one-line storage_tip.",
          "If nothing in the image is food, set no_food=true and return an empty list.",
          fewShot ? `This user's past corrections (learn from them):\n${fewShot}` : "",
        ].filter(Boolean).join("\n"),
        input: [{ role: "user", content: [
          { type: "input_text", text: data.focus ? `This is a close-up of the label for "${data.focus}". Return just that item and read its printed date carefully.` : data.kind === "receipt" ? "Extract food line items from this receipt. Receipts have no expiry dates and no visual condition (use cannot_tell)." : "List the food items in these photos." },
          ...data.images.map((u) => ({ type: "input_image", image_url: u })),
        ] }],
        schema: { name: "scan", schema: {
          type: "object", additionalProperties: false, required: ["no_food", "items"],
          properties: { no_food: { type: "boolean" }, items: { type: "array", items: { type: "object", additionalProperties: false,
            required: ["name", "category", "sub_category", "quantity", "unit", "confidence", "alternatives", "visual_condition", "printed_date", "shelf_life_hint"],
            properties: {
              name: { type: "string" },
              category: { type: "string", enum: ["vegetables", "fruits", "dairy", "grains", "cooked", "bakery", "meat", "other"] },
              sub_category: { type: "string", enum: ["leafy_greens", "root_vegetables", "gourds", "other_vegetables", "fruits", "dairy", "grains_pulses", "bakery", "cooked", "other"], description: "leafy_greens=palak/methi/coriander; root_vegetables=potato/carrot/onion/beet; gourds=lauki/bhindi/brinjal/tomato/tinda/karela" },
              quantity: { type: "number" }, unit: { type: "string", enum: ["kg", "g", "l", "ml", "pcs", "servings", "pack"] }, confidence: { type: "number" },
              alternatives: { type: "array", items: { type: "string" } },
              visual_condition: { type: "object", additionalProperties: false, required: ["status", "observations", "confidence"], properties: {
                status: { type: "string", enum: ["looks_fresh", "showing_aging", "visible_spoilage", "cannot_tell"] },
                observations: { type: "array", items: { type: "string" } }, confidence: { type: "number" },
              } },
              printed_date: { type: "object", additionalProperties: false, required: ["found", "type", "value", "raw_text", "confidence", "shelf_life_months", "shelf_life_days"], properties: {
                found: { type: "boolean" }, type: { type: "string", enum: ["expiry", "best_before", "use_by", "mfg"] },
                value: { type: ["string", "null"] }, raw_text: { type: "string" }, confidence: { type: "number" },
                shelf_life_months: { type: "number" }, shelf_life_days: { type: "number" },
              } },
              shelf_life_hint: { type: "object", additionalProperties: false, required: ["min_days", "max_days", "storage", "storage_tip"], properties: {
                min_days: { type: "number" }, max_days: { type: "number" }, storage: { type: "string", enum: ["fridge", "freezer", "pantry", "counter"] }, storage_tip: { type: "string" },
              } },
            } } } },
        } },
      });
      const parsed = JSON.parse(out) as { no_food?: boolean; items: any[] };
      const clamp = (n: unknown) => Math.max(0, Math.min(1, Number(n) || 0));
      const items: ScanItem[] = (parsed.items ?? []).filter((i) => i?.name && i.quantity > 0).slice(0, 25).map((i) => {
        const pd = i.printed_date ?? {};
        const raw = String(pd.raw_text ?? "").slice(0, 120);
        let value = validIso(pd.value ?? null);
        let found = Boolean(pd.found) && value !== null;
        const ambiguous = found && isAmbiguous(raw);
        let calculated = false;
        if (found && pd.type === "mfg") {
          const mo = Number(pd.shelf_life_months) || 0, dy = Number(pd.shelf_life_days) || 0;
          if (mo > 0 || dy > 0) { value = addMonthsDays(value!, mo, dy); calculated = true; }
          else { found = false; value = null; } // an MFG date alone is not an expiry date
        }
        if (ambiguous) found = false;
        const h = i.shelf_life_hint;
        const vc = i.visual_condition ?? {};
        const obs: string[] = (Array.isArray(vc.observations) ? vc.observations : []).map((o: unknown) => String(o).slice(0, 80)).slice(0, 5);
        let status: VisualStatus = ["looks_fresh", "showing_aging", "visible_spoilage", "cannot_tell"].includes(vc.status) ? vc.status : "cannot_tell";
        if (obs.some((o) => SPOIL_WORDS.test(o))) status = "visible_spoilage"; // observed mold/rot always wins
        if (data.kind === "receipt") status = "cannot_tell";
        return {
          name: String(i.name).slice(0, 80), category: i.category, sub_category: SUBS.has(i.sub_category) ? i.sub_category : defaultSubCategory(i.category), quantity: i.quantity, unit: i.unit,
          confidence: clamp(i.confidence),
          alternatives: (Array.isArray(i.alternatives) ? i.alternatives : []).map((a: unknown) => String(a).slice(0, 80)).filter(Boolean).slice(0, 2),
          visual_condition: { status, observations: obs, confidence: clamp(vc.confidence) },
          printed_date: { found, ambiguous, type: pd.type ?? "expiry", value: found || ambiguous ? value : null, raw_text: raw, confidence: clamp(pd.confidence), calculated },
          shelf_life_hint: h && h.max_days > 0 ? { min_days: Math.max(0, Math.round(h.min_days)), max_days: Math.round(h.max_days), storage: h.storage, storage_tip: String(h.storage_tip ?? "").slice(0, 160), source: "typical" as const } : null,
        };
      });
      return { ok: true as const, items, noFood: items.length === 0, learnedFrom: (corr ?? []).length, error: null };
    } catch (e) {
      return { ok: false as const, items: [] as ScanItem[], noFood: false, learnedFrom: 0, error: errMsg(e) };
    }
  });

/* ---------------- Decide for me ---------------- */
export type MealDecision = {
  recommended_dish: string; why: string[]; cook_time: number; servings: number; steps: string[]; cook_by: string;
  uses_items: { inventory_item_id: string; name: string; use_amount: number; unit: string }[];
  extra_ingredients_needed: string[]; alternatives: string[];
};

export const decideMeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ itemIds: z.array(z.string().uuid()).max(30) }).parse(d))
  .handler(async ({ data, context }) => {
    // Items are always re-read under the caller's own session; client-sent details are never trusted.
    const { items, prefs } = await loadContext(context.supabase);
    const allergies: string[] = (prefs?.allergies ?? []).filter(Boolean);
    const excluded: string[] = [];
    const usable = items.filter((i: any) => {
      const d = daysUntil(i.expiry_date);
      const ok = (d === null || d >= 0) && i.visual_condition !== "visible_spoilage" && !containsAllergen(i.name + " " + i.category, allergies);
      if (!ok && data.itemIds.includes(i.id)) excluded.push(i.name);
      return ok;
    });
    const ranked = rankItems(usable, prefsWeights(prefs));
    const scanned = ranked.filter((r) => data.itemIds.includes(r.item.id));
    const pool = (scanned.length ? [...scanned, ...ranked.filter((r) => !data.itemIds.includes(r.item.id)).slice(0, 4)] : ranked.slice(0, 8));
    const byId = new Map(pool.map((r) => [r.item.id, r]));
    const ctx = pool.map((r) => ({ id: r.item.id, name: r.item.name, quantity: Number(r.item.quantity), unit: r.item.unit, risk_score: r.risk.score, days_left: r.risk.days, visual_condition: (r.item as any).visual_condition ?? "cannot_tell" }));

    const finish = (d: MealDecision, source: "ai" | "curated", aiError: string | null) => {
      d.uses_items = d.uses_items.filter((u) => byId.has(u.inventory_item_id)).map((u) => {
        const it = byId.get(u.inventory_item_id)!.item;
        return { inventory_item_id: it.id, name: it.name, unit: it.unit, use_amount: Math.max(0, Math.min(Number(it.quantity), Number(u.use_amount) || 0)) };
      });
      if (containsAllergen([d.recommended_dish, ...d.extra_ingredients_needed].join(" "), allergies)) return null;
      return { source, decision: d, excluded, aiError };
    };

    if (ctx.length === 0) return { source: "curated" as const, decision: null, excluded, aiError: "No usable items" };
    try {
      const out = await callAi({
        instructions: `You decide ONE dish for an Indian home kitchen to cook next, using the highest risk_score items first. Use ONLY the given inventory items plus basic staples; list anything else in extra_ingredients_needed. Strictly avoid allergens: ${allergies.join(", ") || "none"}. why = 2-4 short reasons that reference risk score, days left and visual condition. use_amount is in each item's own unit and never more than available. cook_by like "today" or "within 2 days" based on days_left. alternatives = 2 other dish names. Never claim food is safe.`,
        input: JSON.stringify({ inventory: ctx }),
        schema: { name: "decision", schema: {
          type: "object", additionalProperties: false,
          required: ["recommended_dish", "why", "uses_items", "extra_ingredients_needed", "cook_time", "servings", "steps", "cook_by", "alternatives"],
          properties: {
            recommended_dish: { type: "string" }, why: { type: "array", items: { type: "string" } },
            uses_items: { type: "array", items: { type: "object", additionalProperties: false, required: ["inventory_item_id", "name", "use_amount", "unit"], properties: { inventory_item_id: { type: "string" }, name: { type: "string" }, use_amount: { type: "number" }, unit: { type: "string" } } } },
            extra_ingredients_needed: { type: "array", items: { type: "string" } }, cook_time: { type: "integer" }, servings: { type: "integer" },
            steps: { type: "array", items: { type: "string" } }, cook_by: { type: "string" }, alternatives: { type: "array", items: { type: "string" } },
          },
        } },
      });
      const r = finish(JSON.parse(out) as MealDecision, "ai", null);
      if (r && r.decision.uses_items.length) return r;
      throw new AiUnavailableError("AI suggestion failed safety checks");
    } catch (e) {
      const { data: lib } = await context.supabase.from("recipes").select("*");
      const top = pool[0];
      const cands = (lib ?? []).map((r: any) => ({ r, hits: pool.filter((p) => (r.key_ingredients as string[]).some((k) => p.item.name.toLowerCase().includes(k) || k.includes(p.item.name.toLowerCase().split(" ")[0]))) }))
        .filter((x: any) => x.hits.length && !containsAllergen([...(x.r.allergens as string[]), ...(x.r.ingredients as any[]).map((i) => i.name)].join(" "), allergies))
        .sort((a: any, b: any) => Math.max(...b.hits.map((h: any) => h.risk.score)) - Math.max(...a.hits.map((h: any) => h.risk.score)) || b.hits.length - a.hits.length);
      const best = cands[0];
      if (!best) return { source: "curated" as const, decision: null, excluded, aiError: errMsg(e) };
      const days = Math.min(...best.hits.map((h: any) => h.risk.days ?? 99));
      const d: MealDecision = {
        recommended_dish: best.r.title, cook_time: best.r.minutes, servings: best.r.servings, steps: best.r.steps,
        why: best.hits.slice(0, 3).map((h: any) => `${h.item.name}: risk ${h.risk.score}${h.risk.days !== null ? `, ${h.risk.days} day(s) left` : ", no date"}${(h.item as any).visual_condition === "showing_aging" ? ", showing aging" : ""}`),
        uses_items: best.hits.map((h: any) => ({ inventory_item_id: h.item.id, name: h.item.name, unit: h.item.unit, use_amount: 0 })),
        extra_ingredients_needed: (best.r.ingredients as { name: string }[]).map((i) => i.name).filter((n) => !best.hits.some((h: any) => n.toLowerCase().includes(h.item.name.toLowerCase().split(" ")[0]))).slice(0, 8),
        cook_by: days <= 0 ? "today" : days <= 2 ? `within ${days} day${days === 1 ? "" : "s"}` : "this week",
        alternatives: cands.slice(1, 3).map((c: any) => c.r.title),
      };
      void top;
      return finish(d, "curated", errMsg(e)) ?? { source: "curated" as const, decision: null, excluded, aiError: errMsg(e) };
    }
  });
