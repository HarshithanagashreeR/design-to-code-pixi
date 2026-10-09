import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2, Moon, Sun, ChefHat, Clock, Leaf, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import heroImg from "@/assets/auth-produce.jpg";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — WasteWise AI" },
      { name: "description", content: "Sign in to WasteWise AI — your AI-powered kitchen assistant for scanning food, tracking freshness and reducing waste." },
      { property: "og:title", content: "Sign in — WasteWise AI" },
      { property: "og:description", content: "A better future starts on your plate." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

export function useAuthTheme() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => { setTheme(document.documentElement.dataset.authTheme === "light" ? "light" : "dark"); }, []);
  function toggle() {
    const t = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.authTheme = t;
    try { localStorage.setItem("auth-theme", t); } catch { /* ignore */ }
    setTheme(t);
  }
  return { theme, toggle };
}

export function ThemeToggle() {
  const { theme, toggle } = useAuthTheme();
  return (
    <button type="button" onClick={toggle} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className="grid h-10 w-10 place-items-center rounded-full border bg-card text-foreground transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

const FEATURES = [
  { icon: Clock, t: "Smart Food Insights", d: "Understand what to use first." },
  { icon: ChefHat, t: "AI-Powered Recipes", d: "Cook with what you already have." },
  { icon: Leaf, t: "Food Rescue", d: "Give surplus food another purpose." },
];

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-root grid min-h-screen bg-background text-foreground lg:grid-cols-[46fr_54fr]">
      <div className="relative order-2 flex min-w-0 flex-col bg-[image:var(--hero-gradient)] px-5 py-6 sm:px-10 lg:order-1 lg:px-14 lg:py-8">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="WasteWise AI home"><Logo /></Link>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center py-6">
          <div className="w-full max-w-[420px] fade-up">
            <div className="rounded-2xl border bg-card p-6 shadow-[var(--shadow-lift)] sm:p-7">{children}</div>
            <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" />Your kitchen data stays private to your account.</p>
          </div>
        </div>
      </div>
      <div className="relative order-1 h-44 overflow-hidden bg-deep-forest lg:order-2 lg:h-auto">
        <img src={heroImg} alt="Overhead view of fresh greens, tomatoes, carrots, lemons, grains and pulses on a wooden table" className="absolute inset-0 h-full w-full object-cover" width={1280} height={1600} />
        <div className="absolute inset-0 bg-gradient-to-b from-deep-forest/60 via-deep-forest/75 to-deep-forest/95" />
        <div className="absolute inset-0 hidden flex-col justify-end p-10 text-on-dark lg:flex xl:p-14">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime">Intelligence for a greener planet</p>
          <h2 className="mt-4 max-w-[34rem] font-display text-[clamp(2.5rem,4vw,3.75rem)] leading-[1.08] text-on-dark">Waste less. Live greener. <span className="italic text-lime">Change more.</span></h2>
          <p className="mt-4 max-w-md leading-relaxed text-on-dark-muted">Scan your food, see what to use first, and turn surplus into meals or donations.</p>
          <ul className="mt-8 grid max-w-2xl grid-cols-3 gap-3">
            {FEATURES.map(({ icon: I, t, d }) => (
              <li key={t} className="rounded-xl border border-on-dark/15 bg-deep-forest/80 p-4 backdrop-blur-md">
                <I className="h-5 w-5 text-lime" />
                <p className="mt-2 text-sm font-semibold text-on-dark">{t}</p>
                <p className="mt-1 text-xs leading-relaxed text-on-dark-soft">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
    </div>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [confirm, setConfirm] = useState("");
  const [name, setName] = useState(""); const [show, setShow] = useState(false); const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { if (data.session) navigate({ to: "/dashboard", replace: true }); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (s && e !== "PASSWORD_RECOVERY") navigate({ to: "/dashboard", replace: true }); });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  const emailErr = touched.email && !/^\S+@\S+\.\S+$/.test(email) ? "Enter a valid email address" : null;
  const pwErr = touched.pw && mode !== "forgot" && password.length < 8 ? "At least 8 characters" : null;
  const confirmErr = mode === "signup" && touched.confirm && confirm !== password ? "Passwords don't match" : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ email: true, pw: true, confirm: true });
    if (!/^\S+@\S+\.\S+$/.test(email)) return;
    if (mode === "forgot") {
      setBusy(true);
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + "/reset-password" });
      setBusy(false);
      return error ? toast.error(error.message) : toast.success("If that email has an account, a reset link is on its way.");
    }
    if (password.length < 8 || (mode === "signup" && confirm !== password)) return;
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + "/dashboard", data: { display_name: name || undefined } } });
        if (error) throw error;
        if (!data.session) {
          const { error: e2 } = await supabase.auth.signInWithPassword({ email, password });
          if (e2) { if (/invalid login/i.test(e2.message)) { toast.error("This email already has an account. Log in instead."); setMode("signin"); return; } throw e2; }
        }
        toast.success("Account created — welcome! Scan your first item.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      if (/already registered|already been registered/i.test(msg)) { toast.error("This email already has an account. Log in instead."); setMode("signin"); }
      else if (/not confirmed/i.test(msg)) toast.error("Please confirm your email first — check your inbox for the link.");
      else if (/invalid login/i.test(msg)) toast.error("Email or password is incorrect.");
      else if (/pwned|leaked|weak/i.test(msg)) toast.error("This password appears in known data leaks. Please choose another.");
      else toast.error(msg);
    } finally { setBusy(false); }
  }

  async function google() {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
    if (r.error) toast.error(r.error.message ?? "Google sign-in failed");
  }

  const title = mode === "signin" ? "Welcome Back" : mode === "signup" ? "Create your account" : "Reset your password";
  const sub = mode === "signin" ? "Sign in to continue your sustainable food journey." : mode === "signup" ? "Your AI-powered kitchen assistant — start scanning in seconds." : "Enter your email and we'll send you a reset link.";

  return (
    <AuthLayout>
      <h1 className="font-display text-3xl">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{sub}</p>
      <form onSubmit={submit} noValidate className="mt-7 space-y-4">
        {mode === "signup" && <Field id="name" label="Full name"><Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" className="h-11" /></Field>}
        <Field id="email" label="Email address" error={emailErr}>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, email: true }))} autoComplete="email" aria-invalid={!!emailErr} className="h-11" />
        </Field>
        {mode !== "forgot" && <Field id="pw" label="Password" error={pwErr} extra={mode === "signin" && <button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => setMode("forgot")}>Forgot password?</button>}>
          <div className="relative">
            <Input id="pw" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, pw: true }))} autoComplete={mode === "signin" ? "current-password" : "new-password"} aria-invalid={!!pwErr} className="h-11 pr-11" />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
          </div>
        </Field>}
        {mode === "signup" && <Field id="confirm" label="Confirm password" error={confirmErr}>
          <Input id="confirm" type={show ? "text" : "password"} value={confirm} onChange={(e) => setConfirm(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, confirm: true }))} autoComplete="new-password" aria-invalid={!!confirmErr} className="h-11" />
        </Field>}
        <Button className="h-12 w-full rounded-xl text-base font-semibold transition hover:shadow-[0_0_0_3px_var(--lime)] active:scale-[0.98]" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}{mode === "signin" ? "Log In" : mode === "signup" ? "Create account" : "Send reset link"}
        </Button>
      </form>
      {mode !== "forgot" && <>
        <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or continue with<span className="h-px flex-1 bg-border" /></div>
        <Button variant="outline" className="h-12 w-full rounded-xl bg-card transition active:scale-[0.98]" onClick={google} type="button">
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" /></svg>Google
        </Button>
      </>}
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {mode === "signin" ? "New to WasteWise AI?" : mode === "signup" ? "Already have an account?" : "Remembered it?"}{" "}
        <button className="font-semibold text-primary hover:underline" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setTouched({}); }}>{mode === "signin" ? "Create an account" : "Log in"}</button>
      </p>
    </AuthLayout>
  );
}

export function Field({ id, label, error, extra, children }: { id: string; label: string; error?: string | null; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between"><Label htmlFor={id}>{label}</Label>{extra}</div>
      {children}
      {error && <p className="text-xs font-medium text-destructive" role="alert">{error}</p>}
    </div>
  );
}
