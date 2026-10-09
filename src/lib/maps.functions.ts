import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_maps";

export type Centre = {
  id: string; name: string; address: string; lat: number; lng: number; distanceKm: number;
  types: string[]; kind: string; rating?: number; ratingCount?: number; phone?: string; website?: string;
  openNow?: boolean; hours?: string[]; mapsUrl?: string;
};

function creds() {
  const lk = process.env["LOVABLE_API_KEY"]; const gk = process.env["GOOGLE_MAPS_API_KEY"];
  if (!lk || !gk) throw new Error("Google Maps isn't connected to this app.");
  return { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk };
}
async function fail(res: Response): Promise<never> {
  const body = await res.text();
  console.error(`Maps request failed [${res.status}]: ${body}`);
  if (res.status === 403) throw new Error("Google Maps refused the request (403). The connected key may not allow this Maps API.");
  if (res.status === 429) throw new Error("Google Maps limit reached for today. Try again later.");
  throw new Error(`Google Maps request failed [${res.status}]`);
}
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371, r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** Address or locality → coordinates (Geocoding API). */
export const geocodeAddress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ address: z.string().trim().min(3).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const res = await fetch(`${GATEWAY_URL}/maps/api/geocode/json?region=in&address=${encodeURIComponent(data.address)}`, { headers: creds() });
    if (!res.ok) await fail(res);
    const j = (await res.json()) as { status: string; results?: { formatted_address: string; geometry: { location: { lat: number; lng: number } } }[] };
    const r = j.results?.[0];
    if (!r) return { ok: false as const, error: j.status === "ZERO_RESULTS" ? "We couldn't find that address. Try a nearby landmark or locality." : `Address lookup failed (${j.status}).` };
    return { ok: true as const, lat: r.geometry.location.lat, lng: r.geometry.location.lng, label: r.formatted_address };
  });

const QUERIES: { q: string; kind: string }[] = [
  { q: "food bank OR food donation centre OR community kitchen", kind: "Food bank / kitchen" },
  { q: "NGO charitable trust food distribution", kind: "NGO / trust" },
  { q: "orphanage OR children's home", kind: "Children's home" },
  { q: "old age home OR homeless shelter OR women's shelter", kind: "Shelter / care home" },
  { q: "gurudwara langar OR temple annadanam OR mosque OR church community meals", kind: "Religious / community" },
];
const MASK = "places.id,places.displayName,places.formattedAddress,places.location,places.types,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.regularOpeningHours.weekdayDescriptions,places.currentOpeningHours.openNow,places.googleMapsUri";

type P = { id: string; displayName?: { text?: string }; formattedAddress?: string; location?: { latitude: number; longitude: number }; types?: string[]; rating?: number; userRatingCount?: number; nationalPhoneNumber?: string; internationalPhoneNumber?: string; websiteUri?: string; regularOpeningHours?: { weekdayDescriptions?: string[] }; currentOpeningHours?: { openNow?: boolean }; googleMapsUri?: string };

/** Nearby potential recipients via Places API (New) Text Search — 5 bounded queries, deduplicated, filtered to the radius. */
export const findDonationCentres = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), radiusKm: z.union([z.literal(2), z.literal(5), z.literal(10), z.literal(20), z.literal(50)]) }).parse(d))
  .handler(async ({ data }) => {
    const headers = { ...creds(), "Content-Type": "application/json", "X-Goog-FieldMask": MASK };
    const origin = { lat: data.lat, lng: data.lng };
    const seen = new Map<string, Centre>();
    const results = await Promise.all(QUERIES.map(async ({ q, kind }) => {
      const res = await fetch(`${GATEWAY_URL}/places/v1/places:searchText`, {
        method: "POST", headers,
        body: JSON.stringify({ textQuery: q, pageSize: 10, locationBias: { circle: { center: { latitude: data.lat, longitude: data.lng }, radius: Math.min(data.radiusKm * 1000, 50000) } } }),
      });
      if (!res.ok) await fail(res);
      return { kind, places: ((await res.json()) as { places?: P[] }).places ?? [] };
    }));
    for (const { kind, places } of results) for (const p of places) {
      if (!p.location || seen.has(p.id)) continue;
      const c = { lat: p.location.latitude, lng: p.location.longitude };
      const d = km(origin, c);
      if (d > data.radiusKm) continue;
      seen.set(p.id, { id: p.id, name: p.displayName?.text ?? "Unnamed place", address: p.formattedAddress ?? "", ...c, distanceKm: Math.round(d * 10) / 10, types: p.types ?? [], kind,
        rating: p.rating, ratingCount: p.userRatingCount, phone: p.internationalPhoneNumber ?? p.nationalPhoneNumber, website: p.websiteUri,
        openNow: p.currentOpeningHours?.openNow, hours: p.regularOpeningHours?.weekdayDescriptions, mapsUrl: p.googleMapsUri });
    }
    return { centres: [...seen.values()].sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 30) };
  });
