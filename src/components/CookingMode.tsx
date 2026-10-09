import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, Pause, Play, RotateCcw, Users, X, CheckCheck, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import type { GeneratedRecipe } from "@/lib/ai.functions";
import { cn } from "@/lib/utils";

/** Reads a duration written in a step ("simmer 10 minutes", "1-2 min", "1 hour"). Returns seconds or null. */
export function stepSeconds(step: string): number | null {
  const m = step.match(/(\d+)(?:\s*[-–to]+\s*(\d+))?\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/i);
  if (!m) return null;
  const n = Number(m[2] ?? m[1]);
  const u = m[3].toLowerCase();
  return u.startsWith("h") ? n * 3600 : u.startsWith("s") ? n : n * 60;
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function StepTimer({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds); const [run, setRun] = useState(false);
  useEffect(() => { setLeft(seconds); setRun(false); }, [seconds]);
  useEffect(() => {
    if (!run) return;
    const t = setInterval(() => setLeft((l) => { if (l <= 1) { setRun(false); try { navigator.vibrate?.(300); } catch { /* ignore */ } return 0; } return l - 1; }), 1000);
    return () => clearInterval(t);
  }, [run]);
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-secondary/60 px-4 py-3">
      <Clock className="h-5 w-5 text-primary" />
      <span className={cn("font-mono text-2xl tabular-nums", left === 0 && "text-primary")}>{left === 0 ? "Done" : fmt(left)}</span>
      <div className="ml-auto flex gap-2">
        <Button size="sm" variant={run ? "outline" : "default"} onClick={() => setRun((r) => !r)} disabled={left === 0}>{run ? <Pause /> : <Play />}{run ? "Pause" : "Start timer"}</Button>
        <Button size="sm" variant="ghost" aria-label="Reset timer" onClick={() => { setLeft(seconds); setRun(false); }}><RotateCcw /></Button>
      </div>
    </div>
  );
}

/** Full-screen, one-step-at-a-time cooking view. Step 0 is the ingredient checklist. */
export function CookingMode({ recipe, onClose, onFinish }: { recipe: GeneratedRecipe | null; onClose: () => void; onFinish?: () => void }) {
  const [i, setI] = useState(0); const [got, setGot] = useState<number[]>([]);
  useEffect(() => { setI(0); setGot([]); }, [recipe]);
  const steps = recipe?.steps ?? [];
  const total = steps.length + 1;
  const secs = useMemo(() => (i > 0 ? stepSeconds(steps[i - 1] ?? "") : null), [i, steps]);
  useEffect(() => {
    if (!recipe) return;
    const k = (e: KeyboardEvent) => { if (e.key === "ArrowRight") setI((x) => Math.min(x + 1, total - 1)); if (e.key === "ArrowLeft") setI((x) => Math.max(x - 1, 0)); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [recipe, total]);
  if (!recipe) return null;
  const last = i === total - 1;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[100dvh] max-h-none w-screen max-w-none flex-col gap-0 rounded-none p-0 sm:h-[90vh] sm:max-w-2xl sm:rounded-2xl [&>button]:hidden">
        <header className="border-b px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Cooking mode</p>
              <DialogTitle className="font-display text-2xl leading-tight">{recipe.title}</DialogTitle>
              <DialogDescription className="mt-1 flex gap-4 text-xs"><span className="flex items-center gap-1"><Clock className="h-3 w-3" />{recipe.minutes || "—"} min total</span><span className="flex items-center gap-1"><Users className="h-3 w-3" />{recipe.servings} servings</span><span>{i === 0 ? "Ingredients" : `Step ${i} of ${steps.length}`}</span></DialogDescription>
            </div>
            <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close cooking mode"><X /></Button>
          </div>
          <Progress value={(i / (total - 1 || 1)) * 100} className="mt-3 h-1.5" />
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-6">
          {i === 0 ? (
            <div>
              <h3 className="flex items-center gap-2 font-semibold"><ListChecks className="h-4 w-4 text-primary" />Get your ingredients ready</h3>
              <ul className="mt-3 space-y-2">
                {recipe.ingredients.map((g, k) => (
                  <li key={k}><label className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition-colors", got.includes(k) && "border-primary/40 bg-primary/5")}>
                    <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={got.includes(k)} onChange={(e) => setGot((s) => e.target.checked ? [...s, k] : s.filter((x) => x !== k))} />
                    <span className={cn("flex-1", got.includes(k) && "line-through text-muted-foreground")}>{g.name}</span>
                    <span className="text-right text-muted-foreground">{g.quantity}{!g.inventory_item_id && <span className="block text-[10px] italic">not in your inventory</span>}</span>
                  </label></li>
                ))}
              </ul>
              {steps.length === 0 && <p className="mt-4 text-sm text-muted-foreground">This recipe has no written steps.</p>}
            </div>
          ) : (
            <div className="space-y-6">
              <p className="font-display text-sm text-primary">Step {i}</p>
              <p className="text-xl leading-relaxed sm:text-2xl">{steps[i - 1]}</p>
              {secs && <StepTimer seconds={secs} />}
            </div>
          )}
          {last && recipe.safety_note && <p className="mt-6 text-xs text-muted-foreground">{recipe.safety_note}</p>}
        </div>

        <footer className="flex items-center gap-2 border-t px-5 py-4">
          <Button variant="outline" onClick={() => setI((x) => x - 1)} disabled={i === 0}><ChevronLeft />Back</Button>
          <div className="mx-auto hidden gap-1 sm:flex">{Array.from({ length: total }).map((_, k) => <button key={k} aria-label={k === 0 ? "Ingredients" : `Step ${k}`} onClick={() => setI(k)} className={cn("h-2 w-2 rounded-full bg-border", k === i && "w-5 bg-primary", k < i && "bg-primary/50")} />)}</div>
          {last
            ? <Button className="ml-auto" onClick={() => { onClose(); onFinish?.(); }}><CheckCheck />Finish & update inventory</Button>
            : <Button className="ml-auto" onClick={() => setI((x) => x + 1)}>{i === 0 ? "Start cooking" : "Next"}<ChevronRight /></Button>}
        </footer>
      </DialogContent>
    </Dialog>
  );
}
