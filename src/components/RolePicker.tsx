import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Home, HandHeart, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

type Role = "household" | "donor" | "recipient";
const OPTIONS: { r: Role; icon: typeof Home; title: string; text: string }[] = [
  { r: "household", icon: Home, title: "Household / hostel", text: "Track food at home or in a mess and cut waste." },
  { r: "donor", icon: HandHeart, title: "Donor", text: "Canteen, caterer or shop listing surplus food." },
  { r: "recipient", icon: Users, title: "Recipient / NGO", text: "Claim and collect rescued food." },
];

export function useMyRoles() {
  return useQuery({ queryKey: ["my_roles"], queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", u.user!.id);
    if (error) throw error; return (data ?? []).map((r) => r.role);
  } });
}

export function RolePicker({ open, onDone }: { open?: boolean; onDone?: () => void }) {
  const roles = useMyRoles(); const qc = useQueryClient();
  const [sel, setSel] = useState<Role[]>([]); const [busy, setBusy] = useState(false);
  const show = open ?? (roles.isSuccess && roles.data.length === 0);
  async function save() {
    if (!sel.length) return toast.error("Pick at least one role");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const current = roles.data ?? [];
    const del = current.filter((r) => r !== "admin" && !sel.includes(r as Role));
    if (del.length) await supabase.from("user_roles").delete().eq("user_id", u.user!.id).in("role", del);
    const add = sel.filter((r) => !current.includes(r));
    const { error } = add.length ? await supabase.from("user_roles").insert(add.map((role) => ({ user_id: u.user!.id, role }))) : { error: null };
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Roles saved"); qc.invalidateQueries({ queryKey: ["my_roles"] }); onDone?.();
  }
  return (
    <Dialog open={show} onOpenChange={(o) => !o && onDone?.()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>How will you use WasteWise AI?</DialogTitle><DialogDescription>Pick one or more. You can change this later in Settings.</DialogDescription></DialogHeader>
        <div className="grid gap-2">{OPTIONS.map(({ r, icon: Icon, title, text }) => {
          const on = sel.includes(r);
          return <button key={r} type="button" aria-pressed={on} onClick={() => setSel((s) => on ? s.filter((x) => x !== r) : [...s, r])} className={`flex gap-3 rounded-lg border p-3 text-left transition ${on ? "border-primary bg-secondary" : "hover:bg-muted"}`}><Icon className="mt-0.5 h-5 w-5 text-primary" /><span><span className="block font-semibold">{title}</span><span className="text-sm text-muted-foreground">{text}</span></span></button>;
        })}</div>
        <DialogFooter><Button onClick={save} disabled={busy}>Continue</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
