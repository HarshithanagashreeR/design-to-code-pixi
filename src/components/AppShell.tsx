import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LayoutDashboard, Refrigerator, Sparkles, ChefHat, HandHeart, MessageCircle, BarChart3, Settings, LogOut, Menu, X, CalendarDays } from "lucide-react";
import { ScanFoodButton } from "./FoodScanner";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "./Logo";
import { useProfile } from "@/lib/api";
import { JudgeOverlay } from "./JudgeMode";
import { SpoilageAlert } from "./SpoilageAlert";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/inventory", label: "Smart Inventory", icon: Refrigerator },
  { to: "/calendar", label: "Meal Planner", icon: CalendarDays },
  { to: "/optimize", label: "Priority Queue", icon: Sparkles },
  { to: "/recipes", label: "Recipe Assistant", icon: ChefHat },
  { to: "/rescue", label: "Food Rescue", icon: HandHeart },
  { to: "/assistant", label: "EcoBite AI", icon: MessageCircle },
  { to: "/impact", label: "Impact", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: profile } = useProfile();

  async function signOut() {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const nav = (
    <nav className="flex flex-col gap-1" aria-label="Main">
      {NAV.map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to} onClick={() => setOpen(false)}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent"
          activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground font-semibold" }}>
          <Icon className="h-4 w-4 shrink-0" />{label}
        </Link>
      ))}
    </nav>
  );

  const footer = (
    <div className="border-t pt-4">
      <p className="truncate px-3 text-sm font-semibold">{profile?.display_name ?? "…"}</p>
      <p className="px-3 text-xs capitalize text-muted-foreground">{profile?.persona?.replace("_", " ")}</p>
      <button onClick={signOut} className="mt-3 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent"><LogOut className="h-4 w-4" />Sign out</button>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col justify-between border-r bg-sidebar p-4 lg:flex">
        <div><Link to="/dashboard" className="mb-8 block px-2"><Logo /></Link>{nav}</div>
        {footer}
      </aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
        <Link to="/dashboard"><Logo /></Link>
        <button aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)} className="rounded-lg p-2 hover:bg-muted">{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
      </header>
      {open && (
        <div className="fixed inset-x-0 top-[57px] bottom-0 z-20 flex flex-col justify-between overflow-y-auto bg-sidebar p-4 lg:hidden">{nav}{footer}</div>
      )}
      <SpoilageAlert />
      <div className="min-w-0"><JudgeOverlay /><main className="min-w-0 px-4 pb-28 pt-6 sm:px-8 sm:pt-8 lg:pb-8"><div className="mx-auto max-w-6xl"><Outlet /></div></main></div>
      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-end border-t bg-card/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 backdrop-blur lg:hidden">
        {BOTTOM.slice(0, 2).map((n) => <BottomLink key={n.to} {...n} />)}
        <div className="grid justify-items-center"><ScanFoodButton floating /></div>
        {BOTTOM.slice(2).map((n) => <BottomLink key={n.to} {...n} />)}
      </nav>
    </div>
  );
}

const BOTTOM = [NAV[0], NAV[1], NAV[2], NAV[4]] as const;
function BottomLink({ to, label, icon: Icon }: (typeof NAV)[number]) {
  return <Link to={to} className="flex flex-col items-center gap-0.5 rounded-lg py-1 text-[11px] font-medium text-muted-foreground transition-colors" activeProps={{ className: "text-primary" }}><Icon className="h-5 w-5" />{label.replace("Smart ", "").replace(" Assistant", "s")}</Link>;
}

export function PageHeader({ title, subtitle, actions, image, imageAlt = "", eyebrow }: { title: string; subtitle?: string; actions?: React.ReactNode; image?: string; imageAlt?: string; eyebrow?: string }) {
  if (image) {
    return (
      <div className="relative mb-6 overflow-hidden rounded-2xl border bg-card shadow-sm">
        <img src={image} alt={imageAlt} width={1600} height={640} className="absolute inset-0 h-full w-full object-cover object-right" />
        <div className="relative flex min-h-40 flex-col gap-4 bg-gradient-to-r from-card via-card/90 to-card/10 p-5 sm:min-h-48 sm:flex-row sm:items-end sm:justify-between sm:p-8">
          <div className="min-w-0 max-w-xl">
            {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{eyebrow}</p>}
            <h1 className="mt-1 font-display text-2xl leading-tight sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </div>
    );
  }
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl leading-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action, image }: { icon: React.ComponentType<{ className?: string }>; title: string; text: string; action?: React.ReactNode; image?: string }) {
  return (
    <div className="surface flex flex-col items-center overflow-hidden px-6 pb-12 text-center">
      {image ? <img src={image} alt="" loading="lazy" width={1200} height={800} className="-mx-6 mb-6 h-40 w-[calc(100%+3rem)] max-w-none object-cover sm:h-52" /> : <div className="pt-12" />}
      <span className="grid h-12 w-12 place-items-center rounded-full bg-secondary text-primary"><Icon className="h-5 w-5" /></span>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function DemoBadge() {
  return <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warning-foreground">Demo</span>;
}
