import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import heroImg from "@/assets/hero-food.jpg";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — WasteWise AI" },
      { name: "description", content: "Sign in to WasteWise AI to track inventory, prevent waste and rescue surplus food." },
      { property: "og:title", content: "Sign in — WasteWise AI" },
      { property: "og:description", content: "Access your food-waste prevention workspace." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { if (data.session) navigate({ to: "/dashboard", replace: true }); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { if (s) navigate({ to: "/dashboard", replace: true }); });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return toast.error("Password must be at least 8 characters");
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + "/dashboard", data: { display_name: name || undefined } } });
        if (error) throw error;
        if (!data.session) {
          const { error: e2 } = await supabase.auth.signInWithPassword({ email, password });
          if (e2) { if (/invalid login/i.test(e2.message)) { toast.error("This email already has an account. Sign in instead."); setMode("signin"); return; } throw e2; }
        }
        toast.success("Account created — welcome! Scan your first item.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      if (/already registered|already been registered/i.test(msg)) { toast.error("This email already has an account. Sign in instead."); setMode("signin"); }
      else if (/not confirmed/i.test(msg)) toast.error("Please confirm your email first — check your inbox for the link.");
      else if (/invalid login/i.test(msg)) toast.error("Email or password is incorrect. New here? Choose “Create an account” below.");
      else toast.error(msg);
    } finally { setBusy(false); }
  }

  async function google() {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
    if (r.error) toast.error(r.error.message ?? "Google sign-in failed");
  }

  return (
    <div className="grid min-h-screen bg-muted/40 lg:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <Link to="/" className="mb-10"><Logo /></Link>
        <div className="mx-auto w-full max-w-md rounded-2xl border bg-card p-8 shadow-[var(--shadow-lift)] fade-up">
          <h1 className="font-display text-3xl">{mode === "signin" ? "Welcome back" : "Create your workspace"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{mode === "signup" ? "Create your account and start scanning your food right away — no email confirmation needed." : "Sign in to pick up where you left off."}</p>
          <Button variant="outline" className="mt-6 w-full" onClick={google} type="button">Continue with Google</Button>
          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" && (
              <div className="space-y-1.5"><Label htmlFor="name">Display name</Label><Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></div>
            )}
            <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
            <div className="space-y-1.5"><Label htmlFor="pw">Password</Label><Input id="pw" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} /></div>
            <Button className="w-full" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {mode === "signin" ? "New to WasteWise?" : "Already have an account?"}{" "}
            <button className="font-semibold text-primary" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>{mode === "signin" ? "Create an account" : "Sign in"}</button>
          </p>
        </div>
      </div>
      <div className="relative hidden lg:block">
        <img src={heroImg} alt="Fresh produce and bread on a linen table" className="absolute inset-0 h-full w-full object-cover" width={1600} height={1104} />
        <div className="absolute inset-0 bg-gradient-to-t from-forest/90 via-forest/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-primary-foreground">
          <p className="text-xs font-bold uppercase tracking-[0.2em] opacity-80">WasteWise AI · EcoBite AI</p>
          <h2 className="mt-3 max-w-md font-display text-4xl leading-tight">Save Food. Reduce Waste. Multiply Impact.</h2>
          <ul className="mt-6 grid max-w-md grid-cols-3 gap-3 text-sm">
            {["Scan any food photo", "Shelf-life calendar", "Spoilage alerts"].map((t) => <li key={t} className="rounded-xl bg-background/15 px-3 py-2 font-semibold backdrop-blur">{t}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}
