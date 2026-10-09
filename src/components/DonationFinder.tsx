import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Crosshair, Globe, Loader2, MapPin, Navigation, Phone, Search, Star, CheckCircle2, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { supabase, uid } from "@/lib/api";
import { geocodeAddress, findDonationCentres, type Centre } from "@/lib/maps.functions";
import { cn } from "@/lib/utils";

const CATS = ["Cooked meals", "Fresh produce", "Packaged food", "Bakery", "Groceries", "Other"];
const UNITS = ["kg", "g", "L", "ml", "pieces", "plates", "packets"];
const RADII = [2, 5, 10, 20, 50] as const;
export const DONATION_STEPS = [
  { key: "preparing", label: "Preparing donation" }, { key: "contacting", label: "Contacting centre" }, { key: "accepted", label: "Acceptance confirmed" },
  { key: "planned", label: "Delivery planned" }, { key: "delivered", label: "Delivered" }, { key: "completed", label: "Completed" },
] as const;
const sel = "h-10 w-full rounded-md border bg-background px-3 text-sm";
const dirUrl = (c: Centre) => `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}&destination_place_id=${c.id}`;

declare global { interface Window { __wwMapsReady?: () => void; google?: any } } // eslint-disable-line @typescript-eslint/no-explicit-any
let mapsPromise: Promise<void> | null = null;
function loadMaps() {
  if (window.google?.maps?.Map) return Promise.resolve();
  if (mapsPromise) return mapsPromise;
  mapsPromise = new Promise((resolve, reject) => {
    window.__wwMapsReady = () => resolve();
    const env = import.meta.env as Record<string, string | undefined>;
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"]}&loading=async&callback=__wwMapsReady&channel=${env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID"]}`;
    s.async = true; s.onerror = () => { mapsPromise = null; reject(new Error("Map failed to load")); };
    document.head.appendChild(s);
  });
  return mapsPromise;
}

function CentreMap({ origin, centres, active, onPick }: { origin: { lat: number; lng: number }; centres: Centre[]; active?: string; onPick: (c: Centre) => void }) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<any>(null); const markers = useRef<any[]>([]); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [err, setErr] = useState(false); const [ready, setReady] = useState(false);
  useEffect(() => { loadMaps().then(() => setReady(true)).catch(() => setErr(true)); }, []);
  useEffect(() => {
    if (!ready || !el.current) return;
    const g = window.google.maps;
    if (!map.current) map.current = new g.Map(el.current, { center: origin, zoom: 12, clickableIcons: false, mapTypeControl: false, streetViewControl: false, styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }] });
    markers.current.forEach((m) => m.setMap(null)); markers.current = [];
    const b = new g.LatLngBounds(); b.extend(origin);
    markers.current.push(new g.Marker({ map: map.current, position: origin, title: "Your location", icon: { path: g.SymbolPath.CIRCLE, scale: 8, fillColor: "#087F5B", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 } }));
    centres.forEach((c, i) => {
      const m = new g.Marker({ map: map.current, position: { lat: c.lat, lng: c.lng }, title: c.name, label: { text: String(i + 1), color: "#fff", fontSize: "11px" } });
      m.addListener("click", () => onPick(c)); markers.current.push(m); b.extend({ lat: c.lat, lng: c.lng });
    });
    if (centres.length) map.current.fitBounds(b, 40); else map.current.setCenter(origin);
  }, [ready, origin, centres]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = centres.find((x) => x.id === active); if (c && map.current) map.current.panTo({ lat: c.lat, lng: c.lng }); }, [active, centres]);
  if (err) return <div className="grid h-72 place-items-center rounded-xl border bg-muted text-sm text-muted-foreground">Map couldn't load here — the list below still works.</div>;
  return <div ref={el} className="h-72 w-full overflow-hidden rounded-xl border lg:h-full lg:min-h-[420px]" aria-label="Map of nearby donation centres" />;
}

type Form = { food_name: string; category: string; quantity: string; unit: string; prepared_at: string; storage: string; allergens: string; consume_by: string; address: string; radius: (typeof RADII)[number] };
const empty: Form = { food_name: "", category: "Cooked meals", quantity: "", unit: "kg", prepared_at: "", storage: "", allergens: "", consume_by: "", address: "", radius: 5 };

export function DonationFinder() {
  const geocode = useServerFn(geocodeAddress); const find = useServerFn(findDonationCentres); const qc = useQueryClient();
  const [f, setF] = useState<Form>(empty); const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((s) => ({ ...s, [k]: v }));
  const [origin, setOrigin] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [locating, setLocating] = useState(false); const [busy, setBusy] = useState(false);
  const [centres, setCentres] = useState<Centre[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const [detail, setDetail] = useState<Centre | null>(null);

  function useMyLocation() {
    if (!navigator.geolocation) return toast.error("Location isn't available on this device — type an address instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setOrigin({ lat: p.coords.latitude, lng: p.coords.longitude, label: "Current location" }); set("address", "Current location"); setLocating(false); },
      () => { setLocating(false); toast.error("Location permission was denied. Type your address or locality instead."); },
      { enableHighAccuracy: true, timeout: 10000 });
  }

  async function search(radius = f.radius) {
    if (!f.food_name.trim()) return toast.error("Enter the food name.");
    if (!(Number(f.quantity) > 0)) return toast.error("Enter a quantity greater than zero.");
    if (!origin && f.address.trim().length < 3) return toast.error("Use your current location or type an address.");
    setBusy(true); setErr(null);
    try {
      let o = origin;
      if (!o || (o.label !== "Current location" && o.label !== f.address)) {
        const g = await geocode({ data: { address: f.address } });
        if (!g.ok) { setErr(g.error); return; }
        o = { lat: g.lat, lng: g.lng, label: g.label }; setOrigin(o); set("address", g.label);
      }
      const r = await find({ data: { lat: o.lat, lng: o.lng, radiusKm: radius } });
      setCentres(r.centres); set("radius", radius);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function select(c: Centre) {
    const { error } = await supabase.from("centre_donations").insert({
      user_id: await uid(), food_name: f.food_name.trim(), category: f.category, quantity: Number(f.quantity), unit: f.unit,
      prepared_at: f.prepared_at ? new Date(f.prepared_at).toISOString() : null, consume_by: f.consume_by ? new Date(f.consume_by).toISOString() : null,
      storage: f.storage, allergens: f.allergens, location_label: origin?.label ?? f.address, centre: c as never, status: "contacting",
    });
    if (error) return toast.error(error.message);
    toast.success(`${c.name} selected. Contact them to confirm they accept the food.`); setDetail(null);
    qc.invalidateQueries({ queryKey: ["centre-donations"] });
    document.getElementById("my-donations")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="space-y-6">
      <section className="surface p-5">
        <h2 className="font-display text-xl">Donate to a nearby centre</h2>
        <p className="mt-1 text-sm text-muted-foreground">Tell us what you have and where you are. We'll find food banks, NGOs, shelters and community kitchens near you on Google Maps.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="d-name">Food name *</Label><Input id="d-name" value={f.food_name} onChange={(e) => set("food_name", e.target.value)} placeholder="e.g. Veg biryani" /></div>
          <div className="space-y-1.5"><Label htmlFor="d-cat">Category</Label><select id="d-cat" className={sel} value={f.category} onChange={(e) => set("category", e.target.value)}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="grid grid-cols-[1fr_auto] gap-2"><div className="space-y-1.5"><Label htmlFor="d-q">Quantity *</Label><Input id="d-q" type="number" min={0} step="any" value={f.quantity} onChange={(e) => set("quantity", e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="d-u">Unit</Label><select id="d-u" className={sel} value={f.unit} onChange={(e) => set("unit", e.target.value)}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></div></div>
          <div className="space-y-1.5"><Label htmlFor="d-p">Prepared / packed at</Label><Input id="d-p" type="datetime-local" value={f.prepared_at} onChange={(e) => set("prepared_at", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="d-c">Consume by</Label><Input id="d-c" type="datetime-local" value={f.consume_by} onChange={(e) => set("consume_by", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="d-s">Storage</Label><Input id="d-s" value={f.storage} onChange={(e) => set("storage", e.target.value)} placeholder="e.g. refrigerated" /></div>
          <div className="space-y-1.5"><Label htmlFor="d-a">Allergens / ingredients</Label><Input id="d-a" value={f.allergens} onChange={(e) => set("allergens", e.target.value)} placeholder="If known" /></div>
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-3"><Label htmlFor="d-addr">Your location *</Label>
            <div className="flex gap-2"><Input id="d-addr" value={f.address} onChange={(e) => { set("address", e.target.value); if (origin?.label === "Current location") setOrigin(null); }} placeholder="Address, locality or landmark" />
              <Button type="button" variant="outline" onClick={useMyLocation} disabled={locating}>{locating ? <Loader2 className="animate-spin" /> : <Crosshair />}<span className="hidden sm:inline">Use my location</span></Button></div></div>
          <div className="space-y-1.5"><Label htmlFor="d-r">Search radius</Label><select id="d-r" className={sel} value={f.radius} onChange={(e) => set("radius", Number(e.target.value) as Form["radius"])}>{RADII.map((r) => <option key={r} value={r}>{r} km</option>)}</select></div>
        </div>
        <Button size="lg" className="mt-5 w-full sm:w-auto" onClick={() => search()} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Search />}{busy ? "Searching Google Maps…" : "Find Nearby Donation Centres"}</Button>
        <p className="mt-3 text-xs text-muted-foreground">Results are places that may accept food — always call first to confirm. We never contact anyone for you.</p>
      </section>

      {err && <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">{err}</div>}

      {centres && origin && (
        <section className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
          <div className="lg:sticky lg:top-4 lg:h-[560px]"><CentreMap origin={origin} centres={centres} active={detail?.id} onPick={setDetail} /></div>
          <div>
            <p className="mb-3 text-sm text-muted-foreground">{centres.length} place{centres.length === 1 ? "" : "s"} within {f.radius} km of {origin.label}</p>
            {centres.length === 0 ? (
              <div className="surface p-6 text-center text-sm"><p>No matching organisations found in this area.</p>
                {f.radius < 50 && <Button className="mt-3" variant="outline" onClick={() => search(RADII.find((r) => r > f.radius)!)}>Expand to {RADII.find((r) => r > f.radius)} km</Button>}</div>
            ) : (
              <ul className="space-y-3 lg:max-h-[560px] lg:overflow-y-auto lg:pr-1">
                {centres.map((c, i) => (
                  <li key={c.id} className={cn("surface p-4", detail?.id === c.id && "ring-2 ring-primary")}>
                    <div className="flex gap-3">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold leading-snug">{c.name}</h3>
                        <p className="mt-0.5 text-xs text-muted-foreground">{c.kind} · {c.distanceKm} km{c.rating ? <> · <Star className="inline h-3 w-3 fill-current text-warning" /> {c.rating} ({c.ratingCount})</> : null}{c.openNow !== undefined && <> · <span className={c.openNow ? "text-primary" : ""}>{c.openNow ? "Open now" : "Closed now"}</span></>}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{c.address}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => setDetail(c)}>View details</Button>
                          {c.phone && <Button size="sm" variant="outline" asChild><a href={`tel:${c.phone.replace(/\s/g, "")}`}><Phone />Call</a></Button>}
                          {c.website && <Button size="sm" variant="outline" asChild><a href={c.website} target="_blank" rel="noreferrer"><Globe />Website</a></Button>}
                          <Button size="sm" variant="outline" asChild><a href={dirUrl(c)} target="_blank" rel="noreferrer"><Navigation />Directions</a></Button>
                          <Button size="sm" onClick={() => select(c)}><CheckCircle2 />Select this centre</Button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          {detail && <>
            <DialogHeader><DialogTitle>{detail.name}</DialogTitle><DialogDescription>{detail.kind} · {detail.distanceKm} km away</DialogDescription></DialogHeader>
            <dl className="space-y-2 text-sm">
              <div className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />{detail.address || "Address unavailable"}</div>
              <div className="flex gap-2"><Phone className="h-4 w-4 shrink-0 text-muted-foreground" />{detail.phone ?? "Phone number unavailable"}</div>
              <div className="flex gap-2"><Globe className="h-4 w-4 shrink-0 text-muted-foreground" />{detail.website ? <a className="truncate text-primary underline" href={detail.website} target="_blank" rel="noreferrer">{detail.website}</a> : "Website unavailable"}</div>
              {detail.rating && <div className="flex gap-2"><Star className="h-4 w-4 shrink-0 text-muted-foreground" />{detail.rating} from {detail.ratingCount} Google reviews</div>}
              <div><p className="font-medium">Opening hours</p>{detail.hours?.length ? <ul className="mt-1 text-muted-foreground">{detail.hours.map((h) => <li key={h}>{h}</li>)}</ul> : <p className="text-muted-foreground">Unavailable</p>}</div>
            </dl>
            <p className="text-xs text-muted-foreground">Listed on Google Maps. This doesn't mean they accept food donations — call to confirm.</p>
            <DialogFooter className="gap-2 sm:justify-start">
              <Button variant="outline" asChild><a href={dirUrl(detail)} target="_blank" rel="noreferrer"><Navigation />Directions</a></Button>
              <Button onClick={() => select(detail)}><CheckCircle2 />Select this centre</Button>
            </DialogFooter>
          </>}
        </DialogContent>
      </Dialog>

      <MyCentreDonations />
    </div>
  );
}

type Row = { id: string; food_name: string; quantity: number; unit: string; category: string; status: string; centre: Centre; contacted_at: string | null; accepted: boolean | null; delivery_at: string | null; notes: string; consume_by: string | null; created_at: string };

function MyCentreDonations() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["centre-donations"], queryFn: async () => { const { data, error } = await supabase.from("centre_donations").select("*").order("created_at", { ascending: false }); if (error) throw error; return data as unknown as Row[]; } });
  async function upd(id: string, patch: Record<string, unknown>, msg?: string) {
    const { error } = await supabase.from("centre_donations").update(patch as never).eq("id", id);
    if (error) return toast.error(error.message); if (msg) toast.success(msg); qc.invalidateQueries({ queryKey: ["centre-donations"] });
  }
  const rows = q.data ?? [];
  return (
    <section id="my-donations">
      <h2 className="mb-3 flex items-center gap-2 font-display text-xl"><Building2 className="h-5 w-5 text-primary" />My centre donations</h2>
      {q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : rows.length === 0 ? <p className="surface p-5 text-sm text-muted-foreground">Select a centre above to start a donation. It'll be saved here so you can track it.</p> : (
        <div className="grid gap-3 md:grid-cols-2">{rows.map((r) => <DonationCard key={r.id} r={r} upd={upd} />)}</div>
      )}
    </section>
  );
}

function DonationCard({ r, upd }: { r: Row; upd: (id: string, p: Record<string, unknown>, m?: string) => Promise<unknown> }) {
  const [when, setWhen] = useState(r.delivery_at ? r.delivery_at.slice(0, 16) : ""); const [notes, setNotes] = useState(r.notes);
  const idx = DONATION_STEPS.findIndex((s) => s.key === r.status);
  const c = r.centre;
  return (
    <article className="surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><h3 className="font-semibold">{r.food_name} · {r.quantity} {r.unit}</h3><p className="text-sm text-muted-foreground">to {c.name}</p></div>
        <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", r.status === "cancelled" ? "bg-muted" : r.status === "completed" ? "bg-primary text-primary-foreground" : "bg-secondary")}>{r.status === "cancelled" ? "Cancelled" : DONATION_STEPS[idx]?.label}</span>
      </div>
      {r.status !== "cancelled" && <ol className="mt-3 flex gap-1">{DONATION_STEPS.map((s, i) => <li key={s.key} title={s.label} className={cn("h-1.5 flex-1 rounded-full", i <= idx ? "bg-primary" : "bg-border")} />)}</ol>}
      <div className="mt-3 flex flex-wrap gap-2">
        {c.phone && <Button size="sm" variant="outline" asChild><a href={`tel:${c.phone.replace(/\s/g, "")}`}><Phone />Call</a></Button>}
        <Button size="sm" variant="outline" asChild><a href={dirUrl(c)} target="_blank" rel="noreferrer"><Navigation />Directions</a></Button>
      </div>
      {r.contacted_at && <p className="mt-2 text-xs text-muted-foreground">Contacted {new Date(r.contacted_at).toLocaleString()}</p>}
      <div className="mt-3 space-y-2">
        {r.status === "contacting" && <>
          {!r.contacted_at && <Button size="sm" variant="outline" onClick={() => upd(r.id, { contacted_at: new Date().toISOString() }, "Contact recorded")}>I've contacted them</Button>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => upd(r.id, { accepted: true, status: "accepted", contacted_at: r.contacted_at ?? new Date().toISOString() }, "Marked as accepted")}>They agreed to accept</Button>
            <Button size="sm" variant="ghost" onClick={() => upd(r.id, { accepted: false, status: "cancelled" }, "Marked as declined — search again for another centre")}>They declined</Button>
          </div>
        </>}
        {(r.status === "accepted" || r.status === "planned") && <div className="space-y-2">
          <Label htmlFor={`w-${r.id}`}>Planned delivery</Label><Input id={`w-${r.id}`} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery notes (contact person, gate, timing)" rows={2} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={!when} onClick={() => upd(r.id, { delivery_at: new Date(when).toISOString(), notes, status: "planned" }, "Delivery planned")}>Save delivery plan</Button>
            {r.status === "planned" && <Button size="sm" onClick={() => upd(r.id, { status: "delivered", notes }, "Marked delivered")}>Mark delivered</Button>}
          </div>
        </div>}
        {r.status === "delivered" && <Button size="sm" onClick={() => upd(r.id, { status: "completed" }, "Donation completed — thank you!")}><CheckCircle2 />Mark completed</Button>}
        {["contacting", "accepted", "planned"].includes(r.status) && <button className="text-xs text-muted-foreground underline" onClick={() => upd(r.id, { status: "cancelled" }, "Donation cancelled")}>Cancel donation</button>}
        {r.delivery_at && r.status !== "accepted" && r.status !== "planned" && <p className="text-xs text-muted-foreground">Delivery: {new Date(r.delivery_at).toLocaleString()}{r.notes && ` · ${r.notes}`}</p>}
      </div>
    </article>
  );
}
