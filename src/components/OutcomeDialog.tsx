import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOutcome } from "@/lib/api";
import { fmtQty, type FoodItem } from "@/lib/domain";

export function OutcomeDialog({ item, outcome, onClose }: { item: FoodItem | null; outcome: "consumed" | "discarded" | "donated"; onClose: () => void }) {
  const [qty, setQty] = useState("");
  const m = useOutcome();
  useEffect(() => { if (item) setQty(String(item.quantity)); }, [item]);
  async function go() {
    if (!item) return;
    const n = Number(qty);
    if (!(n > 0)) return toast.error("Enter a quantity greater than 0");
    if (n > Number(item.quantity)) return toast.error(`Only ${fmtQty(item.quantity, item.unit)} available`);
    try {
      await m.mutateAsync({ item: item.id, qty: n, outcome });
      toast.success(outcome === "consumed" ? "Logged as used — nice save!" : outcome === "donated" ? "Logged as donated" : "Logged as discarded");
      onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
  }
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{outcome === "consumed" ? "Mark as used" : outcome === "donated" ? "Mark as donated (given away directly)" : "Mark as discarded"}</DialogTitle>
          <DialogDescription>{item?.name} · {item && fmtQty(item.quantity, item.unit)} available</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5"><Label htmlFor="oq">Quantity ({item?.unit})</Label><Input id="oq" type="number" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant={outcome === "discarded" ? "destructive" : "default"} onClick={go} disabled={m.isPending}>Confirm</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
