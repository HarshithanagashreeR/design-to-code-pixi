import assistantImg from "@/assets/hero-food.jpg";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Send, Loader2, Sparkles, BookOpen } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { RecipeVideos } from "@/components/RecipeCards";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { askAssistant } from "@/lib/ai.functions";

export const Route = createFileRoute("/_authenticated/assistant")({
  head: () => ({ meta: [{ title: "EcoBite AI — WasteWise AI" }, { name: "description", content: "Ask about storage, meal planning, donations and your impact." }, { property: "og:title", content: "EcoBite AI — WasteWise AI" }, { property: "og:description", content: "Ask about storage, meal planning, donations and your impact." }] }),
  component: Assistant,
});

type Msg = { role: "user" | "assistant"; content: string; source?: "ai" | "fallback"; dishes?: string[]; ask?: string };
type Action = { label: string; to: "/recipes" | "/rescue" | "/calendar" | "/inventory"; text: string };
const ACTIONS: { keys: RegExp; a: Action }[] = [
  { keys: /recipe|cook|dinner|meal/i, a: { label: "Generate a recipe", to: "/recipes", text: "Open the Recipe Assistant to generate recipes from your at-risk items. Nothing changes until you confirm there." } },
  { keys: /donat|share|rescue|surplus/i, a: { label: "List surplus for rescue", to: "/rescue", text: "Open Food Rescue, where you can review a listing before publishing it." } },
  { keys: /urgent|priorit|plan|expir/i, a: { label: "Open Meal Planner", to: "/calendar", text: "Build a plan around your items that need using first." } },
  { keys: /stor|fridge|freez|discard|log/i, a: { label: "Update inventory", to: "/inventory", text: "Open Smart Inventory to edit storage or log what you used. You'll confirm each change." } },
];
const actionsFor = (t: string) => ACTIONS.filter((x) => x.keys.test(t)).slice(0, 3).map((x) => x.a);
function friendly(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  if (/fetch|network|Failed to/i.test(m)) return "Couldn't reach the server. Check your connection and try again.";
  if (/429|rate/i.test(m)) return "The assistant is busy right now. Please wait a moment and try again.";
  return m;
}
const SUGGESTIONS = ["What should I cook tonight with what's expiring?", "How should I store spinach and bread to last longer?", "Can I donate cooked rice from yesterday?", "Plan 3 dinners around my urgent items"];

function Assistant() {
  const ask = useServerFn(askAssistant);
  const [msgs, setMsgs] = useState<Msg[]>([]); const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const navigate = useNavigate(); const [pending, setPending] = useState<Action | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  async function send(content: string) {
    const c = content.trim(); if (!c || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: c }];
    setMsgs(next); setText(""); setBusy(true); setErr(null);
    try {
      const r = await ask({ data: { messages: next.slice(-20).map(({ role, content }) => ({ role, content })) } });
      setMsgs([...next, { role: "assistant", content: r.reply, source: r.source, dishes: r.dishes, ask: c }]);
      if (r.aiError) setErr(r.aiError);
    } catch (e) { setErr(friendly(e)); setMsgs(next); } finally { setBusy(false); }
  }

  return (
    <div className="fade-up flex h-[calc(100vh-7rem)] flex-col lg:h-[calc(100vh-4rem)]">
      <PageHeader eyebrow="Your kitchen assistant" image={assistantImg} imageAlt="Fresh Indian ingredients" title="EcoBite AI" subtitle="Context-aware answers using your inventory (you can turn sharing off in Settings). Guidance, not a food-safety certification." />
      <div className="surface flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
          {msgs.length === 0 && (
            <div className="py-6 text-center"><Sparkles className="mx-auto h-6 w-6 text-primary" /><p className="mt-2 font-semibold">How can I help you waste less today?</p>
              <div className="mx-auto mt-5 grid max-w-xl gap-2 sm:grid-cols-2">{SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="rounded-lg border p-3 text-left text-sm hover:bg-muted">{s}</button>)}</div></div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                {m.content}
                {m.source && <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">{m.source === "ai" ? <><Sparkles className="h-3 w-3" />Live AI</> : <><BookOpen className="h-3 w-3" />Offline fallback</>}</p>}
                {m.role === "assistant" && (m.dishes?.length ? m.dishes.map((d) => <RecipeVideos key={d} dish={d} />) : /recipe|cook|dinner|meal|make|dish/i.test(m.ask ?? "") ? <RecipeVideos dish={(m.ask ?? "").replace(/[?!.]+$/, "").slice(0, 90)} /> : null)}
                {m.role === "assistant" && actionsFor(m.content).length > 0 && <div className="mt-3 flex flex-wrap gap-2">{actionsFor(m.content).map((a) => <Button key={a.label} size="sm" variant="outline" onClick={() => setPending(a)}>{a.label}</Button>)}</div>}
              </div>
            </div>
          ))}
          {busy && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Thinking…</div>}
          <div ref={end} />
        </div>
        {err && <p className="border-t bg-warning-soft px-5 py-2 text-xs text-warning-foreground">AI notice: {err}</p>}
        <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex gap-2 border-t p-3">
          <Textarea aria-label="Message" rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }} placeholder="Ask about storage, recipes, donations…" className="min-h-10 resize-none" maxLength={4000} />
          <Button disabled={busy || !text.trim()} aria-label="Send"><Send /></Button>
        </form>
      </div>
      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{pending?.label}?</AlertDialogTitle><AlertDialogDescription>{pending?.text} The assistant never changes your records by itself.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => pending && navigate({ to: pending.to })}>Continue</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
