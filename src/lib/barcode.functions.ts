import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callAi } from "./gemini";

export type ShelfLife = {
  unopened_days: number | null; opened_days: number | null; storage: "fridge" | "freezer" | "pantry" | "counter";
  tips: string[]; summary: string; source: "ai" | "typical";
};
export type BarcodeProduct = {
  found: boolean; code: string; name: string; brand: string; quantity_text: string; category: string;
  image: string | null; ingredients: string; allergens: string[]; nutriscore: string | null;
  qty: number | null; unit: string | null;
  shelf: ShelfLife; aiError?: string;
};

// Conservative typical values by category — used when AI is unavailable. Not a safety test.
const TYPICAL: Record<string, Omit<ShelfLife, "source" | "summary">> = {
  dairy: { unopened_days: 7, opened_days: 3, storage: "fridge", tips: ["Keep refrigerated below 5°C", "Close tightly after opening"] },
  bakery: { unopened_days: 4, opened_days: 2, storage: "pantry", tips: ["Store in a cool dry place", "Freeze slices to keep longer"] },
  meat: { unopened_days: 2, opened_days: 1, storage: "fridge", tips: ["Keep on the lowest fridge shelf", "Freeze if not cooking within 1–2 days"] },
  fruits: { unopened_days: 5, opened_days: 2, storage: "fridge", tips: ["Refrigerate once cut"] },
  vegetables: { unopened_days: 5, opened_days: 2, storage: "fridge", tips: ["Refrigerate once opened"] },
  grains: { unopened_days: 180, opened_days: 60, storage: "pantry", tips: ["Use an airtight container after opening"] },
  cooked: { unopened_days: 3, opened_days: 2, storage: "fridge", tips: ["Refrigerate within 2 hours of opening"] },
  other: { unopened_days: 90, opened_days: 30, storage: "pantry", tips: ["Check the printed date on the pack"] },
};

function guessCategory(tags: string): string {
  const t = tags.toLowerCase();
  if (/dairy|milk|cheese|yogurt|curd|paneer|butter|cream/.test(t)) return "dairy";
  if (/bread|bakery|biscuit|cake|bun/.test(t)) return "bakery";
  if (/meat|chicken|fish|egg|seafood/.test(t)) return "meat";
  if (/fruit|juice/.test(t)) return "fruits";
  if (/vegetable/.test(t)) return "vegetables";
  if (/cereal|rice|flour|atta|pasta|noodle|grain|dal|lentil|legume/.test(t)) return "grains";
  if (/meal|ready|prepared/.test(t)) return "cooked";
  return "other";
}

function parseQty(q: string): { qty: number | null; unit: string | null } {
  const m = q.toLowerCase().replace(",", ".").match(/([\d.]+)\s*(kg|g|ml|l|cl)\b/);
  if (!m) return { qty: null, unit: null };
  let n = parseFloat(m[1]); let u = m[2];
  if (u === "cl") { n *= 10; u = "ml"; }
  return Number.isFinite(n) && n > 0 ? { qty: n, unit: u } : { qty: null, unit: null };
}

export const lookupBarcode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ code: z.string().regex(/^\d{6,14}$/, "Barcode must be 6–14 digits") }).parse(d))
  .handler(async ({ data }): Promise<BarcodeProduct> => {
    let p: Record<string, any> | null = null;
    try {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${data.code}.json?fields=product_name,product_name_en,brands,quantity,categories,categories_tags,image_front_small_url,ingredients_text,ingredients_text_en,allergens_tags,nutriscore_grade`, { headers: { "User-Agent": "WasteWiseAI/1.0 (food waste app)" } });
      if (r.ok) { const j = (await r.json()) as { status?: number; product?: Record<string, any> }; if (j.status === 1 && j.product) p = j.product; }
    } catch (e) { console.error("[barcode] lookup failed", e); }

    const name = (p?.product_name_en || p?.product_name || "").trim();
    const category = guessCategory(`${p?.categories ?? ""} ${(p?.categories_tags ?? []).join(" ")} ${name}`);
    const { qty, unit } = parseQty(p?.quantity ?? "");
    const base: Omit<BarcodeProduct, "shelf"> = {
      found: !!p && !!name, code: data.code, name: name || "Unknown product", brand: (p?.brands ?? "").split(",")[0].trim(),
      quantity_text: p?.quantity ?? "", category, image: p?.image_front_small_url ?? null,
      ingredients: (p?.ingredients_text_en || p?.ingredients_text || "").slice(0, 600),
      allergens: (p?.allergens_tags ?? []).map((a: string) => a.replace(/^\w+:/, "")).slice(0, 10),
      nutriscore: p?.nutriscore_grade && /^[a-e]$/.test(p.nutriscore_grade) ? p.nutriscore_grade : null, qty, unit,
    };
    const fallback: ShelfLife = { ...TYPICAL[category], source: "typical", summary: `Typical for ${category} products. Always check the date printed on the pack.` };
    if (!base.found) return { ...base, shelf: fallback };

    try {
      const out = await callAi({
        instructions: "You give typical shelf-life guidance for packaged food products sold in India. Use general food-storage knowledge. Be conservative. Never claim a product is safe; always remind the user that the printed date on the pack is what counts. Return null for a value you are unsure about.",
        input: `Product: ${base.name}${base.brand ? ` by ${base.brand}` : ""}. Pack: ${base.quantity_text || "unknown"}. Category: ${p?.categories ?? category}. Ingredients: ${base.ingredients || "unknown"}.`,
        schema: { name: "shelf", schema: { type: "object", properties: {
          unopened_days: { type: ["integer", "null"] }, opened_days: { type: ["integer", "null"] },
          storage: { type: "string", enum: ["fridge", "freezer", "pantry", "counter"] },
          tips: { type: "array", items: { type: "string" }, maxItems: 4 }, summary: { type: "string" },
        }, required: ["unopened_days", "opened_days", "storage", "tips", "summary"] } },
      });
      const j = JSON.parse(out) as ShelfLife;
      const clamp = (n: unknown) => (typeof n === "number" && n > 0 && n <= 1095 ? Math.round(n) : null);
      return { ...base, shelf: { unopened_days: clamp(j.unopened_days), opened_days: clamp(j.opened_days), storage: ["fridge", "freezer", "pantry", "counter"].includes(j.storage) ? j.storage : fallback.storage, tips: (j.tips ?? []).slice(0, 4).map(String), summary: String(j.summary ?? "").slice(0, 300), source: "ai" } };
    } catch (e) {
      return { ...base, shelf: fallback, aiError: e instanceof Error ? e.message : "AI unavailable" };
    }
  });
