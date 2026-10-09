CREATE TABLE IF NOT EXISTS public.video_cache (
  dish_key text PRIMARY KEY,
  results jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.video_cache TO authenticated;
GRANT ALL ON public.video_cache TO service_role;
ALTER TABLE public.video_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "video cache readable" ON public.video_cache FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  insert into public.profiles(id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1), 'Food Saver'));
  insert into public.user_preferences(user_id) values (new.id);
  return new;
end $function$;

-- Remove all demo rows (real user rows and the curated recipe library are kept)
DELETE FROM public.donation_events WHERE is_demo = true OR listing_id IN (SELECT id FROM public.rescue_listings WHERE is_demo = true);
DELETE FROM public.rescue_claims WHERE is_demo = true OR listing_id IN (SELECT id FROM public.rescue_listings WHERE is_demo = true);
DELETE FROM public.rescue_listings WHERE is_demo = true;
DELETE FROM public.consumption_events WHERE is_demo = true OR food_item_id IN (SELECT id FROM public.food_items WHERE is_demo = true);
UPDATE public.rescue_listings SET food_item_id = NULL WHERE food_item_id IN (SELECT id FROM public.food_items WHERE is_demo = true);
DELETE FROM public.food_items WHERE is_demo = true;
DELETE FROM public.activity_events WHERE is_demo = true;