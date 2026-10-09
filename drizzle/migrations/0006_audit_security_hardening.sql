DROP POLICY IF EXISTS "listing photos read" ON storage.objects;
CREATE POLICY "listing photos read" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'listing-photos' AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.rescue_listings l WHERE l.photo_url = 'storage:' || storage.objects.name)
  )
);
REVOKE EXECUTE ON FUNCTION public.seed_demo_workspace(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cancel_claim(uuid), public.claim_listing(uuid, numeric), public.clear_demo_workspace(), public.complete_claim(uuid), public.confirm_pickup(uuid), public.cook_recipe(text, jsonb), public.has_claim_on(uuid), public.has_role(uuid, app_role), public.record_item_outcome(uuid, numeric, text), public.reset_demo_workspace() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_claim(uuid), public.claim_listing(uuid, numeric), public.clear_demo_workspace(), public.complete_claim(uuid), public.confirm_pickup(uuid), public.cook_recipe(text, jsonb), public.has_claim_on(uuid), public.has_role(uuid, app_role), public.record_item_outcome(uuid, numeric, text), public.reset_demo_workspace() TO authenticated;