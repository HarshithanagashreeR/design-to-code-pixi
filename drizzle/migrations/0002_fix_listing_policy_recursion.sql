create or replace function public.has_claim_on(_listing uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.rescue_claims where listing_id = _listing and claimant_id = auth.uid()) $$;
drop policy "listings readable" on public.rescue_listings;
create policy "listings readable" on public.rescue_listings for select to authenticated
  using (status in ('available','claimed') or donor_id = auth.uid() or public.has_claim_on(id));