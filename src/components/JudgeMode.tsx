import { useSyncExternalStore, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { PlayCircle, RotateCcw, X, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDemo } from "@/lib/api";
import { DEMO_ENABLED } from "@/lib/flags";

// UI-only demo state (step + which side the judge is viewing). It grants no permissions;
// all access is still enforced by the database.
type JudgeState = { active: boolean; step: number; role: "donor" | "recipient" };
const KEY = "wastewise.judge";
const DEFAULT: JudgeState = { active: false, step: 0, role: "recipient" };
let cache: JudgeState | null = null;
const subs = new Set<() => void>();
function read(): JudgeState {
  if (cache) return cache;
  try { cache = { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { cache = DEFAULT; }
  return cache!;
}
export function setJudge(p: Partial<JudgeState>) {
  cache = { ...read(), ...p };
  localStorage.setItem(KEY, JSON.stringify(cache));
  subs.forEach((f) => f());
}
export function useJudge() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read, () => DEFAULT);
}

export const STEPS: { to: string; title: string; text: string; role?: "donor" | "recipient" }[] = [
  { to: "/inventory", title: "1. Detect", text: "15 demo items are loaded — 4 are urgent. Try “Scan photo / receipt” to add items from an image; you confirm every row." },
  { to: "/optimize", title: "2. Predict & decide", text: "The Priority Queue ranks items by a transparent rule-based score. Press “Optimize My Inventory” for a 3-day plan." },
  { to: "/recipes", title: "3. Act — cook", text: "Generate an Indian recipe from at-risk items, then press “I cooked this” to deduct stock in one step." },
  { to: "/rescue", title: "4. Act — share (donor)", text: "As the donor, open “My listings” and list surplus food. The safety checklist must pass first.", role: "donor" },
  { to: "/rescue", title: "5. Claim (recipient)", text: "Switch to recipient. Browse demo listings and claim a quantity — over-claims are refused by the database.", role: "recipient" },
  { to: "/rescue", title: "6. Hand over", text: "In “My claims”, confirm pickup, then mark the demo handover completed. Inventory is deducted only now.", role: "donor" },
  { to: "/impact", title: "7. Measure", text: "Impact counts only food used before expiry and completed donations. Hover any card for how it's calculated." },
];

export function StartGuidedDemo() {
  if (!DEMO_ENABLED) return null;
  return <StartGuidedDemoInner />;
}
function StartGuidedDemoInner() {
  const demo = useDemo(); const navigate = useNavigate();
  async function start() {
    try {
      await demo.mutateAsync("reset");
      setJudge({ active: true, step: 0, role: "recipient" });
      toast.success("Demo workspace loaded");
      navigate({ to: STEPS[0].to });
    } catch (e) { toast.error((e as Error).message); }
  }
  return <Button variant="outline" onClick={start} disabled={demo.isPending}>{demo.isPending ? <Loader2 className="animate-spin" /> : <PlayCircle />}Start Guided Demo</Button>;
}

export function JudgeOverlay() {
  if (!DEMO_ENABLED) return null;
  return <JudgeOverlayInner />;
}
function JudgeOverlayInner() {
  const j = useJudge(); const demo = useDemo(); const navigate = useNavigate();
  const [min, setMin] = useState(false);
  if (!j.active) return null;
  const s = STEPS[j.step];
  const go = (n: number) => { const st = STEPS[n]; setJudge({ step: n, ...(st.role ? { role: st.role } : {}) }); navigate({ to: st.to }); };
  async function reset() {
    try { await demo.mutateAsync("reset"); toast.success("Demo data reset — your own records were not touched"); } catch (e) { toast.error((e as Error).message); }
  }
  return (
    <>
      <div className="sticky top-0 z-40 flex flex-wrap items-center gap-2 border-b bg-warning-soft px-4 py-2 text-sm text-warning-foreground">
        <span className="rounded-full bg-warning px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-warning-foreground">Demo data</span>
        <span className="hidden sm:inline">Guided demo — sample rows only, labelled “Demo”.</span>
        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs font-medium">Viewing as</span>
          <div role="group" aria-label="Demo role" className="flex overflow-hidden rounded-md border border-warning-foreground/30">
            {(["donor", "recipient"] as const).map((r) => (
              <button key={r} onClick={() => setJudge({ role: r })} aria-pressed={j.role === r}
                className={`px-2 py-1 text-xs capitalize ${j.role === r ? "bg-card font-semibold text-foreground" : ""}`}>{r}</button>
            ))}
          </div>
          <Button size="sm" variant="ghost" onClick={reset} disabled={demo.isPending}><RotateCcw />Reset</Button>
          <Button size="sm" variant="ghost" aria-label="Exit guided demo" onClick={() => setJudge({ active: false })}><X /></Button>
        </div>
      </div>
      <div role="dialog" aria-label="Guided demo steps" className="surface fixed bottom-20 right-4 z-40 w-[min(22rem,calc(100vw-2rem))] p-4 shadow-lg lg:bottom-4">
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold">{s.title}</p>
          <button className="text-xs text-muted-foreground underline" onClick={() => setMin(!min)}>{min ? "Show" : "Hide"}</button>
        </div>
        {!min && <>
          <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Step {j.step + 1} of {STEPS.length}</span>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" disabled={j.step === 0} onClick={() => go(j.step - 1)} aria-label="Previous step"><ChevronLeft /></Button>
              {j.step < STEPS.length - 1
                ? <Button size="sm" onClick={() => go(j.step + 1)}>Next<ChevronRight /></Button>
                : <Button size="sm" onClick={() => setJudge({ active: false })}>Finish</Button>}
            </div>
          </div>
          <Link to={s.to} className="mt-2 block text-xs text-primary underline">Go to this step's page</Link>
        </>}
      </div>
    </>
  );
}
