import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles, ChefHat, HandHeart, BarChart3, ScanSearch, Gauge, ListChecks, Recycle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import heroImg from "@/assets/hero-food.jpg";
import rescueImg from "@/assets/rescue.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "WasteWise AI — Save Food. Reduce Waste. Multiply Impact." },
      { name: "description", content: "WasteWise AI predicts which food is about to be wasted, recommends the next best action, and connects surplus with people who need it." },
      { property: "og:title", content: "WasteWise AI — AI-powered food-waste prevention" },
      { property: "og:description", content: "Detect, predict, decide, act and measure: an intelligent loop for rescuing edible food." },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: Sparkles, title: "AI Waste Prevention Engine", text: "A transparent 0–100 risk score for every item, ranked into a priority queue with the next best action and why." },
  { icon: ChefHat, title: "Smart recipes", text: "Recipes built from what you already have, prioritising at-risk ingredients and respecting allergies." },
  { icon: HandHeart, title: "Food rescue marketplace", text: "List surplus, claim what you need, and track every handover from claimed to completed." },
  { icon: BarChart3, title: "Impact analytics", text: "Kilograms saved, money saved and estimated emissions avoided — from recorded events only." },
];

const LOOP = [
  { icon: ScanSearch, step: "Detect", text: "Add food manually or scan a photo or receipt." },
  { icon: Gauge, step: "Predict", text: "Risk is scored from expiry, quantity and storage." },
  { icon: ListChecks, step: "Decide", text: "The engine ranks items and picks an action." },
  { icon: HandHeart, step: "Act", text: "Cook, plan, freeze or share the surplus." },
  { icon: Recycle, step: "Measure", text: "Every outcome feeds your impact report." },
];

function Landing() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" className="hidden sm:inline-flex"><Link to="/auth">Sign in</Link></Button>
          <Button asChild><Link to="/auth">Start Saving Food</Link></Button>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-8 lg:grid-cols-[1.05fr_1fr] lg:pt-14">
        <div className="fade-up">
          <p className="mb-4 inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-bold uppercase tracking-wider text-secondary-foreground">AI for Sustainability</p>
          <h1 className="font-display text-5xl leading-[1.05] sm:text-6xl">Save Food. Reduce Waste. <span className="italic text-primary">Multiply Impact.</span></h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">WasteWise AI spots the food in your kitchen, hostel or store that's about to be wasted, tells you the single best thing to do with it, and connects surplus with people who can use it.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg"><Link to="/auth">Start Saving Food <ArrowRight /></Link></Button>
            <Button asChild size="lg" variant="outline"><Link to="/auth">Explore Food Rescue</Link></Button>
          </div>
        </div>
        <div className="relative">
          <img src={heroImg} alt="Fresh vegetables, bread, eggs and herbs on a linen table" width={1600} height={1104} className="aspect-[4/3] w-full rounded-2xl object-cover shadow-[var(--shadow-lift)]" />
          <div className="surface absolute -bottom-6 left-4 w-64 p-4 sm:left-[-1.5rem]">
            <p className="text-xs font-semibold text-muted-foreground">Next best action</p>
            <p className="mt-1 font-semibold">Baby spinach · 200 g</p>
            <div className="mt-2 flex items-center gap-2"><span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-bold text-destructive">Urgent · 82</span><span className="text-xs text-muted-foreground">Cook it today</span></div>
          </div>
        </div>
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

      <section className="bg-forest text-primary-foreground">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-3xl sm:text-4xl">How it works</h2>
          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {LOOP.map(({ icon: Icon, step, text }, i) => (
              <li key={step} className="rounded-xl border border-primary-foreground/15 p-5">
                <Icon className="h-5 w-5 text-sage" />
                <p className="mt-4 text-xs font-bold uppercase tracking-wider text-sage">0{i + 1}</p>
                <p className="mt-1 text-lg font-semibold">{step}</p>
                <p className="mt-1 text-sm text-primary-foreground/75">{text}</p>
              </li>
            ))}
          </ol>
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
