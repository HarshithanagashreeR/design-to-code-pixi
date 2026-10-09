// Data access layer (browser client; RLS enforces ownership). UI components use these hooks.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Tables = Database["public"]["Tables"];
export type FoodInsert = Omit<Tables["food_items"]["Insert"], "user_id">;

async function uid() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Not signed in");
  return data.user.id;
}
function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export const qk = {
  items: ["items"], profile: ["profile"], prefs: ["prefs"], listings: ["listings"], claims: ["claims"],
  consumption: ["consumption"], donations: ["donations"], activity: ["activity"], saved: ["saved"],
};

export function useUser() {
  return useQuery({ queryKey: ["user"], queryFn: async () => (await supabase.auth.getUser()).data.user });
}
export function useItems() {
  return useQuery({ queryKey: qk.items, queryFn: async () => check(await supabase.from("food_items").select("*").order("created_at", { ascending: false })) });
}
export function useProfile() {
  return useQuery({ queryKey: qk.profile, queryFn: async () => check(await supabase.from("profiles").select("*").eq("id", await uid()).maybeSingle()) });
}
export function usePrefs() {
  return useQuery({ queryKey: qk.prefs, queryFn: async () => check(await supabase.from("user_preferences").select("*").eq("user_id", await uid()).maybeSingle()) });
}
export function useListings() {
  return useQuery({ queryKey: qk.listings, queryFn: async () => check(await supabase.from("rescue_listings").select("*").order("pickup_deadline", { ascending: true })) });
}
export function useClaims() {
  return useQuery({ queryKey: qk.claims, queryFn: async () => check(await supabase.from("rescue_claims").select("*, rescue_listings(*)").order("created_at", { ascending: false })) });
}
export function useConsumption() {
  return useQuery({ queryKey: qk.consumption, queryFn: async () => check(await supabase.from("consumption_events").select("*").order("occurred_at", { ascending: false })) });
}
export function useDonations() {
  return useQuery({ queryKey: qk.donations, queryFn: async () => check(await supabase.from("donation_events").select("*").order("occurred_at", { ascending: false })) });
}
export function useActivity() {
  return useQuery({ queryKey: qk.activity, queryFn: async () => check(await supabase.from("activity_events").select("*").order("created_at", { ascending: false }).limit(30)) });
}
export function useSavedRecipes() {
  return useQuery({ queryKey: qk.saved, queryFn: async () => check(await supabase.from("saved_recipes").select("*").order("created_at", { ascending: false })) });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function useSaveItem() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: FoodInsert }) => {
      if (id) {
        const { initial_quantity: _i, ...rest } = values;
        return check(await supabase.from("food_items").update(rest).eq("id", id).select().single());
      }
      const user_id = await uid();
      const row = check(await supabase.from("food_items").insert({ ...values, user_id, initial_quantity: values.quantity }).select().single());
      await supabase.from("activity_events").insert({ user_id, type: "added", message: `Added ${values.quantity} ${values.unit} of ${values.name}` });
      return row;
    },
    onSuccess: inv,
  });
}
export function useDeleteItem() {
  const inv = useInvalidate();
  return useMutation({ mutationFn: async (id: string) => check(await supabase.from("food_items").delete().eq("id", id)), onSuccess: inv });
}
export function useOutcome() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async (p: { item: string; qty: number; outcome: "consumed" | "discarded" | "donated" }) =>
      check(await supabase.rpc("record_item_outcome", { _item: p.item, _qty: p.qty, _outcome: p.outcome })),
    onSuccess: inv,
  });
}
export function useRpc(name: "claim_listing" | "cancel_claim" | "confirm_pickup" | "complete_claim") {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async (args: Record<string, unknown>) => check(await (supabase.rpc as any)(name, args)),
    onSuccess: inv,
  });
}
export function useDemo() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async (mode: "reset" | "clear") => check(await supabase.rpc(mode === "reset" ? "reset_demo_workspace" : "clear_demo_workspace")),
    onSuccess: inv,
  });
}
export { supabase, uid, check };
