import herbsImg from "@/assets/settings-herbs.jpg";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, RotateCcw, Eraser } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { DEMO_ENABLED } from "@/lib/flags";
import { useProfile, usePrefs, useDemo, supabase, uid } from "@/lib/api";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — WasteWise AI" }, { name: "description", content: "Profile, dietary needs, notifications, scoring and privacy." }, { property: "og:title", content: "Settings — WasteWise AI" }, { property: "og:description", content: "Profile, dietary needs, notifications, scoring and privacy." }] }),
  component: Settings,
});

const sel = "flex h-9 w-full rounded-md border border-input bg-card px-3 text-sm";

function Settings() {
  const profile = useProfile(); const prefs = usePrefs(); const demo = useDemo(); const qc = useQueryClient();
  const [p, setP] = useState({ display_name: "", persona: "household", household_size: 2 });
  const [pr, setPr] = useState({ dietary: "", allergies: "", notify_expiry: true, notify_rescue: true, share_inventory_with_ai: true, emission_factor: 2.5, wE: 1, wQ: 1, wS: 1 });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (profile.data) setP({ display_name: profile.data.display_name, persona: profile.data.persona, household_size: profile.data.household_size }); }, [profile.data]);
  useEffect(() => { if (prefs.data) { const w = prefs.data.risk_weights as any; setPr({ dietary: prefs.data.dietary.join(", "), allergies: prefs.data.allergies.join(", "), notify_expiry: prefs.data.notify_expiry, notify_rescue: prefs.data.notify_rescue, share_inventory_with_ai: prefs.data.share_inventory_with_ai, emission_factor: Number(prefs.data.emission_factor), wE: Number(w?.expiry ?? 1), wQ: Number(w?.quantity ?? 1), wS: Number(w?.storage ?? 1) }); } }, [prefs.data]);

  async function save() {
    if (!p.display_name.trim()) return toast.error("Display name is required");
    if (p.household_size < 1 || p.household_size > 500) return toast.error("Household size must be 1–500");
    if (pr.emission_factor < 0 || pr.emission_factor > 100) return toast.error("Emission factor must be 0–100");
    setBusy(true);
    try {
      const id = await uid();
      const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 20);
      const a = await supabase.from("profiles").update({ display_name: p.display_name.trim().slice(0, 60), persona: p.persona, household_size: p.household_size }).eq("id", id);
      if (a.error) throw a.error;
      const b = await supabase.from("user_preferences").upsert({ user_id: id, dietary: split(pr.dietary), allergies: split(pr.allergies), notify_expiry: pr.notify_expiry, notify_rescue: pr.notify_rescue, share_inventory_with_ai: pr.share_inventory_with_ai, emission_factor: pr.emission_factor, risk_weights: { expiry: pr.wE, quantity: pr.wQ, storage: pr.wS }, updated_at: new Date().toISOString() });
      if (b.error) throw b.error;
      toast.success("Settings saved"); qc.invalidateQueries();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  async function exportData() {
    const tables = ["food_items", "consumption_events", "rescue_listings", "rescue_claims", "donation_events", "saved_recipes", "activity_events", "user_preferences", "profiles"] as const;
    const out: Record<string, unknown> = {};
    for (const t of tables) out[t] = (await (supabase.from(t) as any).select("*")).data;
    const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "wastewise-my-data.json"; a.click(); URL.revokeObjectURL(url);
  }
  async function runDemo(mode: "reset" | "clear") {
    try { await demo.mutateAsync(mode); toast.success(mode === "reset" ? "Demo workspace reset" : "Demo data removed"); } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="fade-up max-w-3xl">
      <PageHeader eyebrow="Preferences" image={herbsImg} imageAlt="Potted herbs on a kitchen counter" title="Settings" subtitle="Your profile, food needs, scoring rules and privacy." actions={<Button onClick={save} disabled={busy}>Save changes</Button>} />
      <div className="space-y-6">
        <ScanAccuracy />
        <section className="surface grid gap-4 p-5 sm:grid-cols-2">
          <h2 className="font-semibold sm:col-span-2">Profile</h2>
          <div className="space-y-1.5"><Label htmlFor="dn">Display name</Label><Input id="dn" value={p.display_name} maxLength={60} onChange={(e) => setP({ ...p, display_name: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="ro">I'm using WasteWise as a…</Label><select id="ro" className={sel} value={p.persona} onChange={(e) => setP({ ...p, persona: e.target.value })}><option value="household">Household</option><option value="donor">Donor (café, store, hostel)</option><option value="recipient">Recipient organisation</option><option value="demo_operator">Demo operator</option></select>
            <p className="text-[11px] text-muted-foreground">Tailors the experience; it doesn't grant extra permissions.</p></div>
          <div className="space-y-1.5"><Label htmlFor="hs">Household size / people served</Label><Input id="hs" type="number" min={1} max={500} value={p.household_size} onChange={(e) => setP({ ...p, household_size: Number(e.target.value) })} /></div>
        </section>
        <section className="surface grid gap-4 p-5 sm:grid-cols-2">
          <h2 className="font-semibold sm:col-span-2">Dietary needs</h2>
          <div className="space-y-1.5"><Label htmlFor="dt">Dietary preferences</Label><Input id="dt" value={pr.dietary} onChange={(e) => setPr({ ...pr, dietary: e.target.value })} placeholder="vegetarian, low-sugar" /></div>
          <div className="space-y-1.5"><Label htmlFor="al">Allergies</Label><Input id="al" value={pr.allergies} onChange={(e) => setPr({ ...pr, allergies: e.target.value })} placeholder="nuts, gluten" /><p className="text-[11px] text-muted-foreground">Always excluded from recipe suggestions.</p></div>
        </section>
        <section className="surface space-y-4 p-5">
          <h2 className="font-semibold">Notifications</h2>
          <p className="text-xs text-muted-foreground">Preferences are saved now; in this prototype alerts appear in the dashboard rather than by email.</p>
          {([["notify_expiry", "Expiry reminders"], ["notify_rescue", "Rescue claim updates"]] as const).map(([k, l]) => <label key={k} className="flex items-center justify-between text-sm">{l}<Switch checked={pr[k]} onCheckedChange={(v) => setPr({ ...pr, [k]: v })} /></label>)}
        </section>
        <section className="surface grid gap-4 p-5 sm:grid-cols-4">
          <h2 className="font-semibold sm:col-span-4">Scoring & impact rules</h2>
          {([["wE", "Expiry weight"], ["wQ", "Quantity weight"], ["wS", "Storage weight"]] as const).map(([k, l]) => <div key={k} className="space-y-1.5"><Label htmlFor={k}>{l}</Label><Input id={k} type="number" min={0} max={3} step={0.1} value={pr[k]} onChange={(e) => setPr({ ...pr, [k]: Math.max(0, Math.min(3, Number(e.target.value))) })} /></div>)}
          <div className="space-y-1.5"><Label htmlFor="ef">kg CO₂e per kg food</Label><Input id="ef" type="number" min={0} max={100} step={0.1} value={pr.emission_factor} onChange={(e) => setPr({ ...pr, emission_factor: Number(e.target.value) })} /></div>
          <p className="text-[11px] text-muted-foreground sm:col-span-4">Weights multiply each factor in the risk score (1 = default). The default 2.5 emission factor is an illustrative average for mixed food waste.</p>
        </section>
        <section className="surface space-y-4 p-5">
          <h2 className="font-semibold">Privacy & data</h2>
          <label className="flex items-center justify-between gap-4 text-sm"><span>Share my inventory with the AI assistant<span className="block text-xs text-muted-foreground">When off, the assistant answers without seeing your items.</span></span><Switch checked={pr.share_inventory_with_ai} onCheckedChange={(v) => setPr({ ...pr, share_inventory_with_ai: v })} /></label>
          <Button variant="outline" onClick={exportData}><Download />Export my data (JSON)</Button>
        </section>
        {DEMO_ENABLED && <section className="surface space-y-3 p-5">
          <h2 className="font-semibold">Demo workspace</h2>
          <p className="text-sm text-muted-foreground">Demo items, history and your sample listing are labelled “Demo”. Your own records are never touched.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => runDemo("reset")} disabled={demo.isPending}><RotateCcw />Reset demo data</Button>
            <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost"><Eraser />Remove demo data</Button></AlertDialogTrigger>
              <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove all demo data?</AlertDialogTitle><AlertDialogDescription>This deletes demo inventory, demo history and your demo listing. You can restore it later with Reset.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => runDemo("clear")}>Remove</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
          </div>
        </section>}
      </div>
    </div>
  );
}

function ScanAccuracy() {
  const q = useQuery({ queryKey: ["scan-accuracy"], queryFn: async () => {
    const [d, c] = await Promise.all([supabase.from("scan_detections").select("edited"), supabase.from("scan_corrections").select("id", { count: "exact", head: true })]);
    const rows = d.data ?? []; return { total: rows.length, ok: rows.filter((r) => !r.edited).length, corrections: c.count ?? 0 };
  } });
  const t = q.data;
  return (
    <section className="surface space-y-1 p-5">
      <h2 className="font-semibold">Scan accuracy</h2>
      {!t || t.total === 0 ? <p className="text-sm text-muted-foreground">No scans confirmed yet. Accuracy appears after your first saved scan.</p> : <>
        <p className="text-3xl font-semibold">{Math.round((t.ok / t.total) * 100)}%</p>
        <p className="text-sm text-muted-foreground">{t.ok} of {t.total} detected items were accepted without edits. {t.corrections} correction(s) are used to improve your future scans.</p>
      </>}
      <p className="text-xs text-muted-foreground" title="Percent of saved scanned items whose name and category you didn't change. Counted from your real saved scans only.">How is this calculated? Saved scanned items whose name and category you didn't change ÷ all saved scanned items.</p>
    </section>
  );
}
