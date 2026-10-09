import rescueImg from "@/assets/rescue.jpg";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { HandHeart, Plus, MapPin, Clock, Search, Package, ShieldAlert } from "lucide-react";
import { DonationFinder } from "@/components/DonationFinder";
import { PageHeader, EmptyState, DemoBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useListings, useClaims, useItems, useUser, useProfile, useRpc, supabase, uid } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { useJudge } from "@/components/JudgeMode";
import { CATEGORIES, CATEGORY_LABEL, UNITS, fmtQty, listingEffectiveStatus, daysUntil, type Listing } from "@/lib/domain";

export const Route = createFileRoute("/_authenticated/rescue")({
  validateSearch: (s: Record<string, unknown>): { donate?: string } => (typeof s.donate === "string" ? { donate: s.donate } : {}),
  head: () => ({ meta: [{ title: "Food Rescue — WasteWise AI" }, { name: "description", content: "List surplus food and claim available donations." }, { property: "og:title", content: "Food Rescue — WasteWise AI" }, { property: "og:description", content: "List surplus food and claim available donations." }] }),
  component: Rescue,
});

const STATUS_CHIP: Record<string, string> = {
  available: "bg-success-soft text-primary", claimed: "bg-warning-soft text-warning-foreground", pickup_confirmed: "bg-secondary text-secondary-foreground",
  completed: "bg-primary text-primary-foreground", cancelled: "bg-muted text-muted-foreground", expired: "bg-danger-soft text-destructive",
};
function Chip({ s }: { s: string }) { return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${STATUS_CHIP[s] ?? "bg-muted"}`}>{s.replace("_", " ")}</span>; }
const sel = "h-9 rounded-md border border-input bg-card px-2 text-sm";
const timeLeft = (d: string) => { const h = (new Date(d).getTime() - Date.now()) / 36e5; return h <= 0 ? "Deadline passed" : h < 24 ? `${Math.round(h)} h left` : `${Math.round(h / 24)} days left`; };

function Rescue() {
  const { donate } = Route.useSearch(); const navigate = useNavigate(); const judge = useJudge();
  const listings = useListings(); const claims = useClaims(); const user = useUser();
  const [q, setQ] = useState(""); const [cat, setCat] = useState("all"); const [within, setWithin] = useState("all"); const [minQty, setMinQty] = useState("");
  const [claimFor, setClaimFor] = useState<Listing | null>(null); const [detail, setDetail] = useState<Listing | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  useEffect(() => { if (donate) setCreateOpen(true); }, [donate]);
  const me = user.data?.id;

  const browse = useMemo(() => (listings.data ?? []).filter((l) => {
    const st = listingEffectiveStatus(l); if (st !== "available") return false;
    if (cat !== "all" && l.category !== cat) return false;
    if (q && !(l.title + l.location + l.donor_name).toLowerCase().includes(q.toLowerCase())) return false;
    if (within !== "all" && new Date(l.pickup_deadline).getTime() - Date.now() > Number(within) * 36e5) return false;
    if (minQty && Number(l.quantity_available) < Number(minQty)) return false;
    return true;
  }), [listings.data, q, cat, within, minQty]);
  const mine = (listings.data ?? []).filter((l) => l.donor_id === me);
  const myClaims = (claims.data ?? []).filter((c: any) => c.claimant_id === me);

  return (
    <div className="fade-up">
      <PageHeader eyebrow="Community sharing" image={rescueImg} imageAlt="Surplus food packed for sharing" title="Food Rescue" subtitle="Share surplus, claim what you can use. Status flows Available → Claimed → Pickup confirmed → Completed." actions={<Button onClick={() => setCreateOpen(true)}><Plus />List surplus food</Button>} />
      <Tabs key={judge.active ? judge.role + judge.step : "n"} defaultValue={!judge.active ? "browse" : judge.step === 5 ? "claims" : judge.role === "donor" ? "mine" : "browse"}>
        <TabsList className="flex-wrap h-auto"><TabsTrigger value="centres">Donate nearby</TabsTrigger><TabsTrigger value="browse">Browse ({browse.length})</TabsTrigger><TabsTrigger value="mine">My listings ({mine.length})</TabsTrigger><TabsTrigger value="claims">My claims ({myClaims.length})</TabsTrigger></TabsList>

        <TabsContent value="browse" className="mt-4">
          <div className="surface mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(3,auto)]">
            <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search food, donor or area…" aria-label="Search listings" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <select className={sel} aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}><option value="all">All categories</option>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select>
            <select className={sel} aria-label="Pickup deadline" value={within} onChange={(e) => setWithin(e.target.value)}><option value="all">Any deadline</option><option value="24">Within 24 h</option><option value="72">Within 3 days</option></select>
            <Input type="number" min={0} placeholder="Min. quantity" aria-label="Minimum quantity" value={minQty} onChange={(e) => setMinQty(e.target.value)} className="w-36" />
          </div>
          {listings.isLoading ? <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-48 rounded-xl" />)}</div>
            : browse.length === 0 ? <EmptyState icon={HandHeart} title="No food listed nearby yet" text="When someone shares surplus food it appears here. Have extra? List it for others." action={<Button onClick={() => setCreateOpen(true)}><Plus />List surplus food</Button>} />
            : <div className="grid gap-4 md:grid-cols-2">{browse.map((l) => (
              <article key={l.id} className="surface flex flex-col p-5">
                <ListingPhoto path={l.photo_url} alt={l.title} />
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-semibold">{l.title}</h3><p className="text-sm text-muted-foreground">{l.donor_name}</p></div><div className="flex shrink-0 gap-1">{l.is_demo && <DemoBadge />}<Chip s={listingEffectiveStatus(l)} /></div></div>
                <p className="mt-2 line-clamp-2 text-sm">{l.description}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1"><Package className="h-3.5 w-3.5" />{fmtQty(l.quantity_available, l.unit)} of {fmtQty(l.quantity_total, l.unit)}</div>
                  <div className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{timeLeft(l.pickup_deadline)}</div>
                  <div className="col-span-2 flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{l.location}</div>
                </dl>
                {l.allergens && <p className="mt-2 text-xs"><span className="font-semibold">Allergens:</span> {l.allergens}</p>}
                <div className="mt-auto flex gap-2 pt-4"><Button size="sm" variant="outline" onClick={() => setDetail(l)}>Details</Button>{l.donor_id !== me && <Button size="sm" onClick={() => setClaimFor(l)}>Claim</Button>}</div>
              </article>))}</div>}
          <p className="mt-4 text-xs text-muted-foreground">Listings marked Demo come from simulated donors for demonstration — they are not real organisations. On those, you act as the donor too to move the handover along.</p>
        </TabsContent>

        <TabsContent value="mine" className="mt-4">
          {mine.length === 0 ? <EmptyState icon={HandHeart} title="You haven't listed anything" text="Share surplus food that's within date and stored safely." action={<Button onClick={() => setCreateOpen(true)}><Plus />List surplus</Button>} />
            : <div className="space-y-4">{mine.map((l) => <MyListing key={l.id} l={l} claims={(claims.data ?? []).filter((c: any) => c.listing_id === l.id)} />)}</div>}
        </TabsContent>

        <TabsContent value="claims" className="mt-4">
          {myClaims.length === 0 ? <EmptyState icon={Package} title="No claims yet" text="Browse available listings and claim what you can collect." />
            : <div className="space-y-3">{myClaims.map((c: any) => <ClaimRow key={c.id} c={c} asDonor={c.rescue_listings?.donor_id == null && c.rescue_listings?.is_demo} />)}</div>}
        </TabsContent>
        <TabsContent value="centres" className="mt-4"><DonationFinder /></TabsContent>
      </Tabs>

      <ClaimDialog listing={claimFor} onClose={() => setClaimFor(null)} />
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="sm:max-w-lg">
          {detail && <><DialogHeader><DialogTitle>{detail.title}</DialogTitle><DialogDescription>{detail.donor_name} · Contact: {detail.contact_pref}</DialogDescription></DialogHeader>
            <div className="space-y-2 text-sm">
              <p>{detail.description}</p>
              <p><b>Available:</b> {fmtQty(detail.quantity_available, detail.unit)} · <b>Category:</b> {CATEGORY_LABEL[detail.category]}</p>
              {detail.prepared_at && <p><b>Prepared/packed:</b> {new Date(detail.prepared_at).toLocaleString()}</p>}
              <p><b>Pickup by:</b> {new Date(detail.pickup_deadline).toLocaleString()} ({timeLeft(detail.pickup_deadline)})</p>
              <p><b>Location:</b> {detail.location}</p>
              <p><b>Storage:</b> {detail.storage_conditions || "Not specified"}</p>
              <p><b>Allergens / ingredients:</b> {detail.allergens || "Not specified — ask the donor"}</p>
              <p><b>Pickup instructions:</b> {detail.pickup_instructions || "Shown by donor after claim"}</p>
              <p className="flex gap-1.5 rounded-md bg-warning-soft p-2 text-xs text-warning-foreground"><ShieldAlert className="h-3.5 w-3.5 shrink-0" />Inspect food at pickup. Keep chilled items cold and consume cooked food within 24 hours of preparation.</p>
            </div></>}
        </DialogContent>
      </Dialog>
      <CreateListing open={createOpen} onOpenChange={(o) => { setCreateOpen(o); if (!o && donate) navigate({ to: "/rescue", search: {}, replace: true }); }} itemId={donate} />
    </div>
  );
}

function ClaimDialog({ listing, onClose }: { listing: Listing | null; onClose: () => void }) {
  const [qty, setQty] = useState(""); const claim = useRpc("claim_listing");
  useEffect(() => { if (listing) setQty(String(Math.min(Number(listing.quantity_available), 1) || listing.quantity_available)); }, [listing]);
  async function go() {
    if (!listing) return; const n = Number(qty);
    if (!(n > 0)) return toast.error("Enter a quantity greater than 0");
    if (n > Number(listing.quantity_available)) return toast.error(`Only ${fmtQty(listing.quantity_available, listing.unit)} available`);
    try { await claim.mutateAsync({ _listing: listing.id, _qty: n }); toast.success("Claimed! See pickup details under My claims."); onClose(); }
    catch (e) { toast.error((e as Error).message); }
  }
  return (
    <Dialog open={!!listing} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Claim {listing?.title}</DialogTitle><DialogDescription>{listing && fmtQty(listing.quantity_available, listing.unit)} available · pickup by {listing && new Date(listing.pickup_deadline).toLocaleString()}</DialogDescription></DialogHeader>
        <div className="space-y-1.5"><Label htmlFor="cq">Quantity ({listing?.unit})</Label><Input id="cq" type="number" step="any" min={0} value={qty} onChange={(e) => setQty(e.target.value)} /></div>
        <p className="text-xs text-muted-foreground">Only claim what you can collect before the deadline.</p>
        <DialogFooter><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={go} disabled={claim.isPending}>Confirm claim</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ClaimActions({ c, asDonor }: { c: any; asDonor: boolean }) {
  const cancel = useRpc("cancel_claim"); const confirm = useRpc("confirm_pickup"); const complete = useRpc("complete_claim");
  const run = async (m: ReturnType<typeof useRpc>, msg: string) => { try { await m.mutateAsync({ _claim: c.id }); toast.success(msg); } catch (e) { toast.error((e as Error).message); } };
  return (
    <div className="flex flex-wrap gap-2">
      {asDonor && c.status === "claimed" && <Button size="sm" onClick={() => run(confirm, "Pickup confirmed")}>Confirm pickup</Button>}
      {asDonor && c.status === "pickup_confirmed" && <Button size="sm" onClick={() => run(complete, "Handover completed — impact recorded")}>Mark completed</Button>}
      {(c.status === "claimed" || c.status === "pickup_confirmed") && c.claimant_id !== null && <Button size="sm" variant="ghost" onClick={() => run(cancel, "Claim cancelled")}>Cancel</Button>}
      {(c.status === "claimed" || c.status === "pickup_confirmed") && c.claimant_id === null && asDonor && <Button size="sm" variant="ghost" onClick={() => run(cancel, "Claim cancelled")}>Cancel</Button>}
    </div>
  );
}

function ClaimRow({ c, asDonor }: { c: any; asDonor: boolean }) {
  const l = c.rescue_listings as Listing;
  return (
    <div className="surface grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{l?.title}</p><Chip s={c.status} />{c.is_demo && <DemoBadge />}</div>
        <p className="text-sm text-muted-foreground">{fmtQty(c.quantity, l?.unit)} · {l?.donor_name} · {l?.location}</p>
        {c.status !== "cancelled" && c.status !== "completed" && <p className="mt-1 text-xs"><b>Pickup:</b> by {new Date(l.pickup_deadline).toLocaleString()} — {l.pickup_instructions || "contact donor"} ({l.contact_pref})</p>}
        {asDonor && c.status !== "completed" && c.status !== "cancelled" && <p className="mt-1 text-xs text-warning-foreground">Demo listing: you also play the donor to advance this handover.</p>}
      </div>
      <ClaimActions c={c} asDonor={asDonor} />
    </div>
  );
}

function MyListing({ l, claims }: { l: Listing; claims: any[] }) {
  const qc = useQueryClient(); const st = listingEffectiveStatus(l);
  async function cancelListing() {
    const { error } = await supabase.from("rescue_listings").update({ status: "cancelled" }).eq("id", l.id);
    if (error) toast.error(error.message); else { toast.success("Listing cancelled"); qc.invalidateQueries(); }
  }
  return (
    <div className="surface p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{l.title}</h3><Chip s={st} />{l.is_demo && <DemoBadge />}</div>
          <p className="text-sm text-muted-foreground">{fmtQty(l.quantity_available, l.unit)} left of {fmtQty(l.quantity_total, l.unit)} · {timeLeft(l.pickup_deadline)}</p></div>
        {st === "available" && claims.every((c) => c.status === "cancelled" || c.status === "completed") && !l.is_demo && <Button size="sm" variant="outline" onClick={cancelListing}>Cancel listing</Button>}
      </div>
      <ul className="mt-3 divide-y border-t">
        {claims.length === 0 && <li className="py-3 text-sm text-muted-foreground">No claims yet.</li>}
        {claims.map((c) => (
          <li key={c.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm"><span className="font-medium">{c.claimant_label ?? "Recipient"}</span> · {fmtQty(c.quantity, l.unit)} <Chip s={c.status} /></div>
            <ClaimActions c={c} asDonor />
          </li>
        ))}
      </ul>
    </div>
  );
}

const listingSchema = z.object({
  title: z.string().trim().min(2, "Add a name").max(120), description: z.string().max(1000), category: z.enum(CATEGORIES),
  quantity_total: z.number().positive("Quantity must be greater than 0"), unit: z.enum(UNITS), kg_per_unit: z.number().positive().nullable(),
  pickup_deadline: z.string().refine((v) => new Date(v).getTime() > Date.now(), "Pickup deadline must be in the future"),
  location: z.string().trim().min(2, "Add a pickup area").max(160), storage_conditions: z.string().max(200), allergens: z.string().max(200),
  pickup_instructions: z.string().max(300), contact_pref: z.string().max(80), donor_name: z.string().trim().min(1).max(80), prepared_at: z.string().nullable(), photo_url: z.string().max(300).nullable(),
});

function CreateListing({ open, onOpenChange, itemId }: { open: boolean; onOpenChange: (o: boolean) => void; itemId?: string }) {
  const items = useItems(); const profile = useProfile(); const qc = useQueryClient();
  const item = (items.data ?? []).find((i) => i.id === itemId);
  const [f, setF] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [chk, setChk] = useState({ withinDate: false, stored: false, packed: false, allergens: false, cookedWindow: false });
  useEffect(() => {
    if (!open) return;
    setPhoto(null); setChk({ withinDate: false, stored: false, packed: false, allergens: false, cookedWindow: false });
    const dl = new Date(Date.now() + 24 * 36e5); dl.setMinutes(0);
    setF({ title: item?.name ?? "", description: item?.notes ?? "", category: item?.category ?? "vegetables", quantity_total: item ? String(item.quantity) : "", unit: item?.unit ?? "kg", kg_per_unit: item?.kg_per_unit ? String(item.kg_per_unit) : "",
      pickup_deadline: new Date(dl.getTime() - dl.getTimezoneOffset() * 6e4).toISOString().slice(0, 16), location: "", storage_conditions: item ? (item.storage === "fridge" ? "Refrigerated" : item.storage) : "", allergens: "", pickup_instructions: "", contact_pref: "In-app", donor_name: profile.data?.display_name ?? "", prepared_at: "", photo_url: "" });
  }, [open, item, profile.data]);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const d = item ? daysUntil(item.expiry_date) : null;
  const blocked = item && (d === null ? false : d < 1);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (blocked) return toast.error("Items past or at their expiry date can't be donated.");
    const isCooked = f.category === "cooked";
    if (!chk.withinDate || !chk.stored || !chk.packed || !chk.allergens || (isCooked && !chk.cookedWindow)) return toast.error("Complete every food-safety check before listing.");
    if (isCooked && f.prepared_at && Date.now() - new Date(f.prepared_at).getTime() > 4 * 36e5 && !/refrig|fridge|chill/i.test(f.storage_conditions ?? "")) return toast.error("Cooked food kept unrefrigerated for over 4 hours can't be listed.");
    if (isCooked && !f.prepared_at) return toast.error("Add when the cooked food was prepared.");
    const p = listingSchema.safeParse({ ...f, quantity_total: Number(f.quantity_total), kg_per_unit: f.kg_per_unit ? Number(f.kg_per_unit) : null, prepared_at: f.prepared_at || null, photo_url: f.photo_url || null });
    if (!p.success) return toast.error(p.error.issues[0].message);
    if (item && (p.data.unit !== item.unit || p.data.quantity_total > Number(item.quantity))) return toast.error(`You can list up to ${fmtQty(item.quantity, item.unit)} of this item`);
    setBusy(true);
    try {
      let photo_url = p.data.photo_url;
      if (photo) {
        const path = `${await uid()}/${crypto.randomUUID()}.${photo.type.split("/")[1]}`;
        const up = await supabase.storage.from("listing-photos").upload(path, photo, { contentType: photo.type });
        if (up.error) throw up.error;
        photo_url = `storage:${path}`;
      }
      const { error } = await supabase.from("rescue_listings").insert({ ...p.data, photo_url, quantity_available: p.data.quantity_total, pickup_deadline: new Date(p.data.pickup_deadline).toISOString(), prepared_at: p.data.prepared_at ? new Date(p.data.prepared_at).toISOString() : null, donor_id: await uid(), food_item_id: item?.id ?? null });
      if (error) throw error;
      toast.success("Listing published"); qc.invalidateQueries(); onOpenChange(false);
    } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }
  const perUnit = ["pcs", "servings", "pack"].includes(f.unit);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>List surplus food</DialogTitle><DialogDescription>{item ? "Your inventory will be updated only after the handover is completed." : "Only list food that's within date, stored correctly and safe to share."}</DialogDescription></DialogHeader>
        {blocked && <p className="rounded-md bg-danger-soft p-3 text-sm text-destructive">This item is at or past its expiry date and isn't eligible for donation.</p>}
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="lt">Food name</Label><Input id="lt" value={f.title ?? ""} onChange={set("title")} required /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="ld">Description</Label><Textarea id="ld" rows={2} value={f.description ?? ""} onChange={set("description")} /></div>
          <div className="space-y-1.5"><Label htmlFor="lc">Category</Label><select id="lc" className={sel + " w-full"} value={f.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-2"><div className="space-y-1.5"><Label htmlFor="lq">Quantity</Label><Input id="lq" type="number" step="any" min={0} value={f.quantity_total ?? ""} onChange={set("quantity_total")} required /></div>
            <div className="space-y-1.5"><Label htmlFor="lu">Unit</Label><select id="lu" className={sel + " w-full"} value={f.unit} onChange={set("unit")} disabled={!!item}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></div></div>
          {perUnit && <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="lk">Approx. kg per {f.unit} (for impact)</Label><Input id="lk" type="number" step="any" min={0} value={f.kg_per_unit ?? ""} onChange={set("kg_per_unit")} /></div>}
          <div className="space-y-1.5"><Label htmlFor="lp">Prepared / packed at</Label><Input id="lp" type="datetime-local" value={f.prepared_at ?? ""} onChange={set("prepared_at")} /></div>
          <div className="space-y-1.5"><Label htmlFor="ldl">Pickup deadline</Label><Input id="ldl" type="datetime-local" value={f.pickup_deadline ?? ""} onChange={set("pickup_deadline")} required /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="ll">Pickup area (approximate)</Label><Input id="ll" value={f.location ?? ""} onChange={set("location")} placeholder="e.g. Indiranagar, near metro" required /></div>
          <div className="space-y-1.5"><Label htmlFor="ls">Storage conditions</Label><Input id="ls" value={f.storage_conditions ?? ""} onChange={set("storage_conditions")} /></div>
          <div className="space-y-1.5"><Label htmlFor="la">Allergens / ingredients</Label><Input id="la" value={f.allergens ?? ""} onChange={set("allergens")} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="lpi">Pickup instructions</Label><Input id="lpi" value={f.pickup_instructions ?? ""} onChange={set("pickup_instructions")} /></div>
          <div className="space-y-1.5"><Label htmlFor="ldn">Donor name</Label><Input id="ldn" value={f.donor_name ?? ""} onChange={set("donor_name")} required /></div>
          <div className="space-y-1.5"><Label htmlFor="lcp">Contact preference</Label><Input id="lcp" value={f.contact_pref ?? ""} onChange={set("contact_pref")} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="lph">Photo (optional, PNG/JPEG/WebP, max 4 MB)</Label><Input id="lph" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            if (file && !["image/png", "image/jpeg", "image/webp"].includes(file.type)) { toast.error("Only PNG, JPEG or WebP images"); e.target.value = ""; return; }
            if (file && file.size > 4 * 1024 * 1024) { toast.error("Photo must be under 4 MB"); e.target.value = ""; return; }
            setPhoto(file); }} /></div>
          <fieldset className="space-y-2 rounded-lg border p-3 sm:col-span-2"><legend className="px-1 text-sm font-semibold">Food-safety checklist (required)</legend>
            {([["withinDate", "The food is within its use-by date"], ["stored", "It has been stored correctly (cold food kept below 5°C)"], ["packed", "It is sealed or hygienically packed"], ["allergens", "I've listed allergens / ingredients accurately"], ...(f.category === "cooked" ? [["cookedWindow", "Cooked food was prepared within the last 24 hours and chilled within 1 hour (or kept hot)"]] : [])] as [keyof typeof chk, string][]).map(([k, label]) => (
              <label key={k} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={chk[k]} onChange={(e) => setChk((c) => ({ ...c, [k]: e.target.checked }))} />{label}</label>))}
          </fieldset>
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={busy || !!blocked}>Publish listing</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ListingPhoto({ path, alt }: { path: string | null; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return;
    if (!path.startsWith("storage:")) { setUrl(path); return; }
    supabase.storage.from("listing-photos").createSignedUrl(path.slice(8), 3600).then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [path]);
  if (!url) return null;
  return <img src={url} alt={alt} loading="lazy" className="-mx-5 -mt-5 mb-3 h-36 w-[calc(100%+2.5rem)] rounded-t-xl object-cover" />;
}
