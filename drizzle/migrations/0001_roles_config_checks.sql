create type public.app_role as enum ('household','donor','recipient','admin');
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
create index user_roles_user_idx on public.user_roles(user_id);
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;

create policy "own roles read" on public.user_roles for select to authenticated using (auth.uid() = user_id or public.has_role(auth.uid(),'admin'));
create policy "self pick non-admin role" on public.user_roles for insert to authenticated with check (auth.uid() = user_id and role <> 'admin');
create policy "self drop non-admin role" on public.user_roles for delete to authenticated using (auth.uid() = user_id and role <> 'admin');

create table public.app_config (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_at timestamptz not null default now()
);
grant select on public.app_config to authenticated;
grant all on public.app_config to service_role;
alter table public.app_config enable row level security;
create policy "config readable" on public.app_config for select to authenticated using (true);
create policy "admin config write" on public.app_config for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
grant insert, update, delete on public.app_config to authenticated;
create trigger t_app_config before update on public.app_config for each row execute function public.touch_updated_at();
insert into public.app_config(key, value, description) values
 ('risk_weights', '{"expiry":1,"storage":1,"quantity":1}', 'Default multipliers for the rule-based waste-risk score'),
 ('emission_factor_kg_co2e_per_kg', '2.5', 'Illustrative CO2e per kg of food saved');

alter table public.food_items add constraint food_items_qty_nonneg check (quantity >= 0 and initial_quantity >= 0) not valid;
alter table public.rescue_listings add constraint listings_qty_nonneg check (quantity_available >= 0 and quantity_total >= 0) not valid;
alter table public.rescue_claims add constraint claims_qty_pos check (quantity > 0) not valid;
create index if not exists food_items_user_idx on public.food_items(user_id, status);
create index if not exists listings_status_idx on public.rescue_listings(status, pickup_deadline);
create index if not exists claims_listing_idx on public.rescue_claims(listing_id);

drop policy "listings readable" on public.rescue_listings;
create policy "listings readable" on public.rescue_listings for select to authenticated
  using (status in ('available','claimed') or donor_id = auth.uid()
    or exists (select 1 from public.rescue_claims c where c.listing_id = rescue_listings.id and c.claimant_id = auth.uid()));