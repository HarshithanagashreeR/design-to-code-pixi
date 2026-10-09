import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Trash2, CalendarDays } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useItems } from "@/lib/api";
import { daysUntil } from "@/lib/domain";

/** Pops up once per session when food has expired, looks spoiled, or expires within a day. */
export function SpoilageAlert() {
  const items = useItems();
  const [open, setOpen] = useState(false);
  const list = useMemo(() => (items.data ?? []).filter((i) => i.status === "active").map((i) => {
    const d = daysUntil(i.expiry_date);
    const spoiled = (i as { visual_condition?: string | null }).visual_condition === "visible_spoilage";
    return { i, d, throwOut: spoiled || (d !== null && d < 0), soon: d !== null && d >= 0 && d <= 1 };
  }).filter((x) => x.throwOut || x.soon), [items.data]);

  useEffect(() => {
    if (!list.length) return;
    const key = "ecobite-alert-" + list.map((x) => x.i.id).sort().join(",");
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1"); setOpen(true);
  }, [list]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-2xl"><AlertTriangle className="h-5 w-5 text-warning" />Food needs attention</DialogTitle>
          <DialogDescription>Based on recorded dates and scan results — not a food-safety test.</DialogDescription>
        </DialogHeader>
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {list.map(({ i, d, throwOut }) => (
            <li key={i.id} className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${throwOut ? "bg-danger-soft" : "bg-warning-soft"}`}>
              <span className="font-semibold">{i.name}</span>
              <span className="flex items-center gap-1 text-xs font-semibold">
                {throwOut ? <><Trash2 className="h-3.5 w-3.5 text-destructive" />Throw out</> : d === 0 ? "Expires today" : "Expires tomorrow"}
              </span>
            </li>
          ))}
        </ul>
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>Later</Button>
          <Button asChild onClick={() => setOpen(false)}><Link to="/calendar"><CalendarDays className="h-4 w-4" />Open calendar</Link></Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
