import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles, ChefHat, HandHeart, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import heroImg from "@/assets/hero-food.jpg";
import rescueImg from "@/assets/rescue.jpg";
import cookImg from "@/assets/cook.jpg";
import { ScanLine, CalendarDays, CookingPot } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "WasteWise AI — Save Food. Reduce Waste. Multiply Impact." },
      { name: "description", content: "WasteWise AI predicts which food is about to be wasted, recommends the next best action, and connects surplus with people who need it." },
      { property: "og:title", content: "WasteWise AI — AI-powered food-waste prevention" },
      { property: "og:description", content: "Scan your food, get a cooking plan, and cook what's about to go to waste first." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RootRedirect,
});

const FEATURES = [
  { icon: Sparkles, title: "AI Waste Prevention Engine", text: "A transparent 0–100 risk score for every item, ranked into a priority queue with the next best action and why." },
  { icon: ChefHat, title: "Smart recipes", text: "Recipes built from what you already have, prioritising at-risk ingredients and respecting allergies." },
  { icon: HandHeart, title: "Food rescue marketplace", text: "List surplus, claim what you need, and track every handover from claimed to completed." },
  { icon: BarChart3, title: "Impact analytics", text: "Kilograms saved, money saved and estimated emissions avoided — from recorded events only." },
];

function RootRedirect() {
  const navigate = useNavigate();
  useEffect(() => { supabase.auth.getSession().then(({ data }) => navigate({ to: data.session ? "/dashboard" : "/auth", replace: true })); }, [navigate]);
  return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading…</div>;
}

export function Landing() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" className="hidden sm:inline-flex"><Link to="/auth">Sign in</Link></Button>
          <Button asChild><Link to="/auth">Start Saving Food</Link></Button>
        </div>
      </header>

      <section className="hero-bg">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-20 pt-8 lg:grid-cols-[1fr_1.1fr] lg:pt-14">
          <div className="fade-up">
            <p className="mb-5 inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">Save Food. Reduce Waste. Multiply Impact.</p>
            <h1 className="font-display text-5xl leading-[1.05] sm:text-6xl">Good food deserves <span className="italic text-primary">a better future.</span></h1>
            <p className="mt-6 max-w-lg text-lg text-muted-foreground">WasteWise AI predicts which food is at risk of going to waste, recommends recipes that use it first, and helps you share surplus with people nearby.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link to="/auth">Start Saving Food <ArrowRight /></Link></Button>
              <Button asChild size="lg" variant="outline"><a href="#how">Explore How It Works</a></Button>
            </div>
          </div>
          <div className="relative">
            <img src={heroImg} alt="Palak, bhindi, tomatoes, lauki, carrots, coriander and dal on a linen table" width={1600} height={1104} className="aspect-[4/3] w-full rounded-2xl object-cover shadow-[var(--shadow-lift)]" />
            <div className="surface absolute -bottom-6 left-4 w-64 p-4 sm:-left-6">
              <p className="text-xs font-semibold text-muted-foreground">Cook today</p>
              <p className="mt-1 font-semibold">Palak dal · lunch</p>
              <p className="mt-1 text-xs text-muted-foreground">Palak expires soonest, so cook it first.</p>
              <p className="mt-2 text-[10px] uppercase tracking-wider text-muted-foreground">Illustrative example</p>
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20">
        <h2 className="font-display text-3xl sm:text-4xl">Three steps. Less waste.</h2>
        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          {[[ScanLine, "Scan", "Point your camera at your food. Items, dates and freshness are read for you."], [CalendarDays, "Plan", "Get a 7-day cooking calendar that uses the most at-risk food first."], [CookingPot, "Cook", "Follow the recipe, tap “Mark cooked”, and your kitchen updates itself."]].map(([Icon, t, d], i) => { const I = Icon as typeof ScanLine; return (
            <li key={t as string} className="surface card-lift relative p-6">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-secondary text-primary"><I className="h-5 w-5" /></span>
              <p className="mt-5 text-xs font-semibold tabular-nums text-muted-foreground">Step {i + 1}</p>
              <h3 className="mt-1 font-display text-2xl">{t as string}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{d as string}</p>
            </li>); })}
        </ol>
      </section>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-20 md:grid-cols-2">
        <div className="md:order-2">
          <h2 className="font-display text-3xl sm:text-4xl">Your week, planned around what's in the fridge.</h2>
          <p className="mt-4 text-muted-foreground">Leafy greens first, soft vegetables next, roots last. Allergies are respected, and nothing is planned after its date.</p>
          <Button asChild className="mt-6"><Link to="/auth">Get my plan <ArrowRight /></Link></Button>
        </div>
        <img src={cookImg} alt="Stirring palak dal in a steel kadai" loading="lazy" width={1200} height={912} className="aspect-[4/3] w-full rounded-2xl object-cover" />
      </section>

      <section className="border-y bg-cream/60">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-2">
          <div>
            <h2 className="font-display text-3xl">The problem is on our plates.</h2>
            <p className="mt-4 text-muted-foreground">Globally, around a fifth of food available to consumers is wasted, much of it at home, while millions go without. Most of it is edible food that was simply forgotten, over-bought, or had nowhere to go.</p>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {[["~19%", "of consumer food wasted"], ["8–10%", "of global emissions linked to food waste"], ["60%", "of it from households"]].map(([n, l]) => (
              <div key={n} className="surface p-4"><p className="font-display text-2xl text-primary sm:text-3xl">{n}</p><p className="mt-1 text-xs text-muted-foreground">{l}</p></div>
            ))}
            <p className="col-span-3 text-xs text-muted-foreground">Illustrative figures based on UNEP Food Waste Index 2024 — not WasteWise user data.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="font-display text-3xl sm:text-4xl">Everything needed to keep food in use.</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="surface p-6">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-secondary text-primary"><Icon className="h-5 w-5" /></span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 md:grid-cols-2">
        <img src={rescueImg} alt="A box of bread and produce being handed over at a food rescue point" loading="lazy" width={1408} height={1008} className="aspect-[4/3] w-full rounded-2xl object-cover" />
        <div>
          <h2 className="font-display text-3xl sm:text-4xl">Surplus shouldn't be a dead end.</h2>
          <p className="mt-4 text-muted-foreground">Cafés, hostels, grocers and households list surplus with pickup deadlines, storage conditions and allergens. Recipients claim exactly what they can use — claims can never exceed what's available, and inventory is only reconciled once the handover is completed.</p>
          <Button asChild className="mt-6"><Link to="/auth">Explore Food Rescue <ArrowRight /></Link></Button>
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:grid-cols-3">
          <div><Logo /><p className="mt-3 text-sm text-muted-foreground">Our mission: keep edible food out of the bin and on someone's plate.</p></div>
          <div className="text-sm"><p className="font-semibold">Product</p><ul className="mt-2 space-y-1 text-muted-foreground"><li><Link to="/auth">Sign in</Link></li><li><Link to="/auth">Food Rescue</Link></li><li><Link to="/auth">Impact analytics</Link></li></ul></div>
          <div className="text-sm text-muted-foreground"><p className="font-semibold text-foreground">About</p><p className="mt-2">Built for the National AI Hackathon — AI for Sustainability track. Risk scores are guidance, not food-safety verification.</p></div>
        </div>
      </footer>
    </div>
  );
}
