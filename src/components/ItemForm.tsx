import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SUB_CATEGORIES, SUB_CATEGORY_LABEL, defaultSubCategory } from "@/lib/domain";
import { CATEGORIES, CATEGORY_LABEL, STORAGE, UNITS, type FoodItem } from "@/lib/domain";
import { useSaveItem } from "@/lib/api";

const schema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  category: z.enum(CATEGORIES),
  sub_category: z.enum(SUB_CATEGORIES),
  quantity: z.number({ invalid_type_error: "Quantity is required" }).positive("Quantity must be greater than 0").max(100000),
  unit: z.enum(UNITS),
  kg_per_unit: z.number().positive().max(100).nullable(),
  purchase_date: z.string().nullable(),
  expiry_date: z.string().nullable(),
  storage: z.enum(STORAGE),
  price: z.number().min(0, "Price can't be negative").max(1000000).nullable(),
  daily_use: z.number().positive().max(10000).nullable(),
  notes: z.string().max(1000).nullable(),
}).refine((v) => !v.purchase_date || !v.expiry_date || v.expiry_date >= v.purchase_date, { message: "Expiry date can't be before purchase date", path: ["expiry_date"] });

export type ItemDraft = Partial<{ name: string; category: string; quantity: number; unit: string }>;

const sel = "flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function ItemForm({ open, onOpenChange, item, draft }: { open: boolean; onOpenChange: (o: boolean) => void; item?: FoodItem | null; draft?: ItemDraft | null }) {
  const save = useSaveItem();
  const [f, setF] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!open) return;
    const today = new Date().toISOString().slice(0, 10);
    setF({
      name: item?.name ?? draft?.name ?? "", category: item?.category ?? draft?.category ?? "vegetables", sub_category: item?.sub_category ?? defaultSubCategory(item?.category ?? draft?.category ?? "vegetables"),
      quantity: String(item?.quantity ?? draft?.quantity ?? ""), unit: item?.unit ?? draft?.unit ?? "pcs",
      kg_per_unit: item?.kg_per_unit != null ? String(item.kg_per_unit) : "", purchase_date: item?.purchase_date ?? (item ? "" : today),
      expiry_date: item?.expiry_date ?? "", storage: item?.storage ?? "fridge", price: item?.price != null ? String(item.price) : "",
      daily_use: item?.daily_use != null ? String(item.daily_use) : "", notes: item?.notes ?? "",
    });
  }, [open, item, draft]);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({
      name: f.name, category: f.category, sub_category: f.sub_category, quantity: f.quantity === "" ? undefined : Number(f.quantity), unit: f.unit,
      kg_per_unit: num(f.kg_per_unit), purchase_date: f.purchase_date || null, expiry_date: f.expiry_date || null, ...((f.expiry_date || "") !== (item?.expiry_date ?? "") ? { expiry_source: "manual" as const } : {}),
      storage: f.storage, price: num(f.price), daily_use: num(f.daily_use), notes: f.notes || null,
    });
    if (!parsed.success) return toast.error(parsed.error.issues[0].message);
    try {
      await save.mutateAsync({ id: item?.id, values: { ...parsed.data, initial_quantity: parsed.data.quantity } });
      toast.success(item ? "Item updated" : "Item added to inventory");
      onOpenChange(false);
    } catch (err) { toast.error(err instanceof Error ? err.message : "Could not save"); }
  }

  const perUnit = ["pcs", "servings", "pack"].includes(f.unit);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? "Edit food item" : "Add food item"}</DialogTitle>
          <DialogDescription>Leave unknown fields blank — WasteWise never invents dates or quantities.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="n">Food name</Label><Input id="n" value={f.name ?? ""} onChange={set("name")} required /></div>
          <div className="space-y-1.5"><Label htmlFor="c">Category</Label><select id="c" className={sel} value={f.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></div>
          <div className="space-y-1.5"><Label htmlFor="sc">Type</Label><select id="sc" className={sel} value={f.sub_category} onChange={set("sub_category")}>{SUB_CATEGORIES.map((c) => <option key={c} value={c}>{SUB_CATEGORY_LABEL[c]}</option>)}</select></div>
          <div className="space-y-1.5"><Label htmlFor="s">Storage</Label><select id="s" className={sel} value={f.storage} onChange={set("storage")}>{STORAGE.map((c) => <option key={c} value={c} className="capitalize">{c}</option>)}</select></div>
          <div className="space-y-1.5"><Label htmlFor="q">Quantity</Label><Input id="q" type="number" step="any" min="0" value={f.quantity ?? ""} onChange={set("quantity")} required /></div>
          <div className="space-y-1.5"><Label htmlFor="u">Unit</Label><select id="u" className={sel} value={f.unit} onChange={set("unit")}>{UNITS.map((c) => <option key={c}>{c}</option>)}</select></div>
          {perUnit && <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="kpu">Approx. weight per {f.unit} (kg, optional)</Label><Input id="kpu" type="number" step="any" min="0" value={f.kg_per_unit ?? ""} onChange={set("kg_per_unit")} placeholder="Needed to count kg saved" /></div>}
          <div className="space-y-1.5"><Label htmlFor="pd">Purchase date</Label><Input id="pd" type="date" value={f.purchase_date ?? ""} onChange={set("purchase_date")} /></div>
          <div className="space-y-1.5"><Label htmlFor="ed">Expiry date</Label><Input id="ed" type="date" value={f.expiry_date ?? ""} onChange={set("expiry_date")} /></div>
          <div className="space-y-1.5"><Label htmlFor="p">Estimated price (₹, total)</Label><Input id="p" type="number" step="any" min="0" value={f.price ?? ""} onChange={set("price")} /></div>
          <div className="space-y-1.5"><Label htmlFor="du">Typical use per day ({f.unit})</Label><Input id="du" type="number" step="any" min="0" value={f.daily_use ?? ""} onChange={set("daily_use")} placeholder="Optional" /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="no">Notes</Label><Textarea id="no" rows={2} value={f.notes ?? ""} onChange={set("notes")} maxLength={1000} /></div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button disabled={save.isPending}>{save.isPending ? "Saving…" : item ? "Save changes" : "Add item"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
