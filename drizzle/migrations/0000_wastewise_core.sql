
-- ===== Profiles & preferences =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Food Saver',
  persona text not null default 'household' check (persona in ('household','donor','recipient','demo_operator')),
  household_size int not null default 2 check (household_size between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own profile read" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "own profile update" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "own profile insert" on public.profiles for insert to authenticated with check (auth.uid() = id);

create table public.user_preferences (
  user_id uuid primary key,
  dietary text[] not null default '{}',
  allergies text[] not null default '{}',
  notify_expiry boolean not null default true,
  notify_rescue boolean not null default true,
  share_inventory_with_ai boolean not null default true,
  emission_factor numeric not null default 2.5 check (emission_factor >= 0 and emission_factor <= 100),
  risk_weights jsonb not null default '{"expiry":1,"quantity":1,"storage":1}'::jsonb,
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.user_preferences to authenticated;
grant all on public.user_preferences to service_role;
alter table public.user_preferences enable row level security;
create policy "own prefs read" on public.user_preferences for select to authenticated using (auth.uid() = user_id);
create policy "own prefs insert" on public.user_preferences for insert to authenticated with check (auth.uid() = user_id);
create policy "own prefs update" on public.user_preferences for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ===== Inventory =====
create table public.food_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'other' check (category in ('vegetables','fruits','dairy','grains','cooked','bakery','meat','other')),
  quantity numeric not null check (quantity >= 0),
  initial_quantity numeric not null check (initial_quantity >= 0),
  unit text not null default 'pcs' check (unit in ('kg','g','l','ml','pcs','servings','pack')),
  kg_per_unit numeric check (kg_per_unit is null or kg_per_unit > 0),
  purchase_date date,
  expiry_date date,
  storage text not null default 'fridge' check (storage in ('fridge','freezer','pantry','counter')),
  price numeric check (price is null or price >= 0),
  daily_use numeric check (daily_use is null or daily_use > 0),
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'active' check (status in ('active','consumed','donated','discarded')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index food_items_user_idx on public.food_items(user_id, status, expiry_date);
grant select, insert, update, delete on public.food_items to authenticated;
grant all on public.food_items to service_role;
alter table public.food_items enable row level security;
create policy "own items read" on public.food_items for select to authenticated using (auth.uid() = user_id);
create policy "own items insert" on public.food_items for insert to authenticated with check (auth.uid() = user_id);
create policy "own items update" on public.food_items for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own items delete" on public.food_items for delete to authenticated using (auth.uid() = user_id);

-- ===== Recipes =====
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  cuisine text not null default 'Any',
  minutes int not null,
  servings int not null,
  ingredients jsonb not null,
  steps jsonb not null,
  key_ingredients text[] not null,
  allergens text[] not null default '{}',
  diets text[] not null default '{}',
  created_at timestamptz not null default now()
);
grant select on public.recipes to authenticated;
grant all on public.recipes to service_role;
alter table public.recipes enable row level security;
create policy "recipes readable" on public.recipes for select to authenticated using (true);

create table public.saved_recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null,
  source text not null default 'ai' check (source in ('ai','curated')),
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index saved_recipes_user_idx on public.saved_recipes(user_id);
grant select, insert, delete on public.saved_recipes to authenticated;
grant all on public.saved_recipes to service_role;
alter table public.saved_recipes enable row level security;
create policy "own saved read" on public.saved_recipes for select to authenticated using (auth.uid() = user_id);
create policy "own saved insert" on public.saved_recipes for insert to authenticated with check (auth.uid() = user_id);
create policy "own saved delete" on public.saved_recipes for delete to authenticated using (auth.uid() = user_id);

-- ===== Events =====
create table public.consumption_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  food_item_id uuid references public.food_items(id) on delete set null,
  item_name text not null,
  category text not null,
  quantity numeric not null check (quantity > 0),
  unit text not null,
  kg numeric,
  value numeric,
  outcome text not null check (outcome in ('consumed','discarded')),
  before_expiry boolean,
  is_demo boolean not null default false,
  occurred_at timestamptz not null default now()
);
create index consumption_user_idx on public.consumption_events(user_id, occurred_at);
grant select on public.consumption_events to authenticated;
grant all on public.consumption_events to service_role;
alter table public.consumption_events enable row level security;
create policy "own consumption read" on public.consumption_events for select to authenticated using (auth.uid() = user_id);

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  type text not null,
  message text not null,
  meta jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index activity_user_idx on public.activity_events(user_id, created_at desc);
grant select, insert on public.activity_events to authenticated;
grant all on public.activity_events to service_role;
alter table public.activity_events enable row level security;
create policy "own activity read" on public.activity_events for select to authenticated using (auth.uid() = user_id);
create policy "own activity insert" on public.activity_events for insert to authenticated with check (auth.uid() = user_id);

-- ===== Rescue marketplace =====
create table public.rescue_listings (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid,
  donor_name text not null check (char_length(donor_name) between 1 and 80),
  contact_pref text not null default 'In-app',
  title text not null check (char_length(title) between 2 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  category text not null check (category in ('vegetables','fruits','dairy','grains','cooked','bakery','meat','other')),
  quantity_total numeric not null check (quantity_total > 0),
  quantity_available numeric not null check (quantity_available >= 0),
  unit text not null check (unit in ('kg','g','l','ml','pcs','servings','pack')),
  kg_per_unit numeric check (kg_per_unit is null or kg_per_unit > 0),
  prepared_at timestamptz,
  pickup_deadline timestamptz not null,
  location text not null check (char_length(location) between 2 and 160),
  pickup_instructions text not null default '',
  storage_conditions text not null default '',
  allergens text not null default '',
  photo_url text,
  food_item_id uuid references public.food_items(id) on delete set null,
  status text not null default 'available' check (status in ('available','claimed','completed','cancelled','expired')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (quantity_available <= quantity_total)
);
create index listings_status_idx on public.rescue_listings(status, pickup_deadline);
grant select, insert, update, delete on public.rescue_listings to authenticated;
grant all on public.rescue_listings to service_role;
alter table public.rescue_listings enable row level security;
create policy "listings readable" on public.rescue_listings for select to authenticated using (true);
create policy "donor insert" on public.rescue_listings for insert to authenticated with check (auth.uid() = donor_id and is_demo = false);
create policy "donor update" on public.rescue_listings for update to authenticated using (auth.uid() = donor_id) with check (auth.uid() = donor_id);
create policy "donor delete" on public.rescue_listings for delete to authenticated using (auth.uid() = donor_id and status in ('available','cancelled','expired'));

create table public.rescue_claims (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.rescue_listings(id) on delete cascade,
  claimant_id uuid,
  claimant_label text,
  quantity numeric not null check (quantity > 0),
  status text not null default 'claimed' check (status in ('claimed','pickup_confirmed','completed','cancelled')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index claims_listing_idx on public.rescue_claims(listing_id);
create index claims_claimant_idx on public.rescue_claims(claimant_id);
grant select on public.rescue_claims to authenticated;
grant all on public.rescue_claims to service_role;
alter table public.rescue_claims enable row level security;
create policy "claim parties read" on public.rescue_claims for select to authenticated using (
  auth.uid() = claimant_id or exists (select 1 from public.rescue_listings l where l.id = listing_id and l.donor_id = auth.uid())
);

create table public.donation_events (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique references public.rescue_claims(id) on delete cascade,
  listing_id uuid not null references public.rescue_listings(id) on delete cascade,
  donor_id uuid,
  recipient_id uuid,
  item_name text not null,
  category text not null,
  quantity numeric not null check (quantity > 0),
  unit text not null,
  kg numeric,
  is_demo boolean not null default false,
  occurred_at timestamptz not null default now()
);
grant select on public.donation_events to authenticated;
grant all on public.donation_events to service_role;
alter table public.donation_events enable row level security;
create policy "donation parties read" on public.donation_events for select to authenticated using (auth.uid() = donor_id or auth.uid() = recipient_id);

-- ===== Helpers =====
create or replace function public.to_kg(_qty numeric, _unit text, _per numeric)
returns numeric language sql immutable set search_path = public as $$
  select case _unit when 'kg' then _qty when 'g' then _qty/1000 when 'l' then _qty when 'ml' then _qty/1000
    else case when _per is null then null else _qty * _per end end
$$;

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger t_items before update on public.food_items for each row execute function public.touch_updated_at();
create trigger t_listings before update on public.rescue_listings for each row execute function public.touch_updated_at();
create trigger t_claims before update on public.rescue_claims for each row execute function public.touch_updated_at();
create trigger t_profiles before update on public.profiles for each row execute function public.touch_updated_at();

-- validate new listings: deadline must be in the future
create or replace function public.validate_listing() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.pickup_deadline <= now() and not new.is_demo then raise exception 'Pickup deadline must be in the future'; end if;
    if not new.is_demo then new.quantity_available := new.quantity_total; new.status := 'available'; end if;
  end if;
  if tg_op = 'UPDATE' and not new.is_demo and current_setting('wastewise.rpc', true) is distinct from 'on' then
    -- donors may edit descriptive fields and cancel; quantities/status move only via RPCs
    new.quantity_available := old.quantity_available;
    new.quantity_total := old.quantity_total;
    new.donor_id := old.donor_id;
    if new.status <> old.status and not (new.status = 'cancelled' and old.status = 'available') then
      new.status := old.status;
    end if;
  end if;
  return new;
end $$;
create trigger v_listing before insert or update on public.rescue_listings for each row execute function public.validate_listing();

-- ===== Inventory RPC: consume / discard =====
create or replace function public.record_item_outcome(_item uuid, _qty numeric, _outcome text)
returns public.food_items language plpgsql security definer set search_path = public as $$
declare it public.food_items; v_kg numeric; v_val numeric;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if _outcome not in ('consumed','discarded') then raise exception 'Invalid outcome'; end if;
  if _qty is null or _qty <= 0 then raise exception 'Quantity must be positive'; end if;
  select * into it from public.food_items where id = _item for update;
  if not found or it.user_id <> auth.uid() then raise exception 'Item not found'; end if;
  if it.status <> 'active' then raise exception 'Item is no longer active'; end if;
  if _qty > it.quantity then raise exception 'Cannot use more than the % % available', it.quantity, it.unit; end if;
  v_kg := public.to_kg(_qty, it.unit, it.kg_per_unit);
  v_val := case when it.price is null or it.initial_quantity = 0 then null else round(it.price * _qty / it.initial_quantity, 2) end;
  insert into public.consumption_events(user_id, food_item_id, item_name, category, quantity, unit, kg, value, outcome, before_expiry, is_demo)
  values (it.user_id, it.id, it.name, it.category, _qty, it.unit, v_kg, v_val, _outcome,
          case when it.expiry_date is null then null else current_date <= it.expiry_date end, it.is_demo);
  update public.food_items set quantity = quantity - _qty,
    status = case when quantity - _qty <= 0 then _outcome else status end
  where id = _item returning * into it;
  insert into public.activity_events(user_id, type, message, meta)
  values (auth.uid(), _outcome, (case when _outcome='consumed' then 'Used ' else 'Discarded ' end) || _qty || ' ' || it.unit || ' of ' || it.name, jsonb_build_object('item_id', it.id));
  return it;
end $$;

-- ===== Rescue RPCs =====
create or replace function public.claim_listing(_listing uuid, _qty numeric)
returns public.rescue_claims language plpgsql security definer set search_path = public as $$
declare l public.rescue_listings; c public.rescue_claims;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if _qty is null or _qty <= 0 then raise exception 'Quantity must be positive'; end if;
  select * into l from public.rescue_listings where id = _listing for update;
  if not found then raise exception 'Listing not found'; end if;
  if l.donor_id = auth.uid() then raise exception 'You cannot claim your own listing'; end if;
  if l.status not in ('available') then raise exception 'Listing is not available'; end if;
  if l.pickup_deadline <= now() then raise exception 'Pickup deadline has passed'; end if;
  if _qty > l.quantity_available then raise exception 'Only % % left', l.quantity_available, l.unit; end if;
  if exists (select 1 from public.rescue_claims where listing_id = _listing and claimant_id = auth.uid() and status in ('claimed','pickup_confirmed')) then
    raise exception 'You already have an active claim on this listing';
  end if;
  perform set_config('wastewise.rpc','on', true);
  update public.rescue_listings set quantity_available = quantity_available - _qty,
    status = case when quantity_available - _qty <= 0 then 'claimed' else 'available' end where id = _listing;
  insert into public.rescue_claims(listing_id, claimant_id, quantity, is_demo) values (_listing, auth.uid(), _qty, l.is_demo) returning * into c;
  insert into public.activity_events(user_id, type, message, meta) values (auth.uid(), 'claim', 'Claimed ' || _qty || ' ' || l.unit || ' of ' || l.title, jsonb_build_object('listing_id', l.id));
  return c;
end $$;

-- who may advance a claim: the donor; for shared demo listings (no donor) the claimant acts as simulated donor
create or replace function public.can_manage_claim(_c public.rescue_claims, _l public.rescue_listings)
returns boolean language sql stable set search_path = public as $$
  select (_l.donor_id = auth.uid()) or (_l.donor_id is null and _l.is_demo and _c.claimant_id = auth.uid())
$$;

create or replace function public.cancel_claim(_claim uuid)
returns public.rescue_claims language plpgsql security definer set search_path = public as $$
declare c public.rescue_claims; l public.rescue_listings;
begin
  select * into c from public.rescue_claims where id = _claim for update;
  if not found then raise exception 'Claim not found'; end if;
  select * into l from public.rescue_listings where id = c.listing_id for update;
  if not (c.claimant_id = auth.uid() or l.donor_id = auth.uid()) then raise exception 'Not allowed'; end if;
  if c.status not in ('claimed','pickup_confirmed') then raise exception 'This claim can no longer be cancelled'; end if;
  perform set_config('wastewise.rpc','on', true);
  update public.rescue_claims set status = 'cancelled' where id = _claim returning * into c;
  update public.rescue_listings set quantity_available = least(quantity_total, quantity_available + c.quantity),
    status = case when status in ('available','claimed') then (case when pickup_deadline > now() then 'available' else 'expired' end) else status end
  where id = l.id;
  insert into public.activity_events(user_id, type, message, meta) values (auth.uid(), 'claim_cancelled', 'Cancelled claim on ' || l.title, jsonb_build_object('claim_id', c.id));
  return c;
end $$;

create or replace function public.confirm_pickup(_claim uuid)
returns public.rescue_claims language plpgsql security definer set search_path = public as $$
declare c public.rescue_claims; l public.rescue_listings;
begin
  select * into c from public.rescue_claims where id = _claim for update;
  if not found then raise exception 'Claim not found'; end if;
  select * into l from public.rescue_listings where id = c.listing_id;
  if not public.can_manage_claim(c, l) then raise exception 'Only the donor can confirm pickup'; end if;
  if c.status <> 'claimed' then raise exception 'Claim must be in CLAIMED state'; end if;
  update public.rescue_claims set status = 'pickup_confirmed' where id = _claim returning * into c;
  insert into public.activity_events(user_id, type, message, meta) values (auth.uid(), 'pickup_confirmed', 'Pickup confirmed for ' || l.title, jsonb_build_object('claim_id', c.id));
  return c;
end $$;

create or replace function public.complete_claim(_claim uuid)
returns public.rescue_claims language plpgsql security definer set search_path = public as $$
declare c public.rescue_claims; l public.rescue_listings; v_kg numeric; it public.food_items;
begin
  select * into c from public.rescue_claims where id = _claim for update;
  if not found then raise exception 'Claim not found'; end if;
  select * into l from public.rescue_listings where id = c.listing_id for update;
  if not public.can_manage_claim(c, l) then raise exception 'Only the donor can complete a handover'; end if;
  if c.status <> 'pickup_confirmed' then raise exception 'Pickup must be confirmed first'; end if;
  update public.rescue_claims set status = 'completed' where id = _claim returning * into c;
  v_kg := public.to_kg(c.quantity, l.unit, l.kg_per_unit);
  insert into public.donation_events(claim_id, listing_id, donor_id, recipient_id, item_name, category, quantity, unit, kg, is_demo)
  values (c.id, l.id, l.donor_id, c.claimant_id, l.title, l.category, c.quantity, l.unit, v_kg, l.is_demo)
  on conflict (claim_id) do nothing;
  -- reconcile donor inventory only now that the handover is completed
  if l.food_item_id is not null then
    select * into it from public.food_items where id = l.food_item_id for update;
    if found and it.unit = l.unit then
      update public.food_items set quantity = greatest(0, quantity - c.quantity),
        status = case when quantity - c.quantity <= 0 then 'donated' else status end where id = it.id;
    end if;
  end if;
  perform set_config('wastewise.rpc','on', true);
  if l.quantity_available <= 0 and not exists (select 1 from public.rescue_claims where listing_id = l.id and status in ('claimed','pickup_confirmed')) then
    update public.rescue_listings set status = 'completed' where id = l.id;
  end if;
  insert into public.activity_events(user_id, type, message, meta) values (auth.uid(), 'donation_completed', 'Handover completed: ' || c.quantity || ' ' || l.unit || ' of ' || l.title, jsonb_build_object('claim_id', c.id));
  return c;
end $$;

-- ===== Curated recipes =====
insert into public.recipes(title, description, cuisine, minutes, servings, ingredients, steps, key_ingredients, allergens, diets) values
('Clear-the-Crisper Vegetable Stir-Fry','A fast, flexible stir-fry for any vegetables that need using.','Asian',20,2,
 '[{"name":"mixed vegetables","quantity":"400 g"},{"name":"garlic","quantity":"2 cloves"},{"name":"soy sauce","quantity":"2 tbsp"},{"name":"rice","quantity":"1 cup cooked"}]',
 '["Slice vegetables evenly.","Heat oil in a wok and fry garlic for 30 seconds.","Add harder vegetables first, then soft ones; cook 5–7 minutes.","Season with soy sauce and serve over rice."]',
 '{vegetables,spinach,capsicum,carrot,cabbage,broccoli,rice,onion,beans}','{soy}','{vegetarian,vegan}'),
('Overripe Banana Oat Pancakes','Turns soft bananas into breakfast.','Breakfast',15,2,
 '[{"name":"ripe bananas","quantity":"2"},{"name":"oats","quantity":"1 cup"},{"name":"milk","quantity":"1/2 cup"},{"name":"egg","quantity":"1"}]',
 '["Blend bananas, oats, milk and egg.","Rest batter 5 minutes.","Cook small pancakes on a greased pan 2 minutes per side."]',
 '{banana,oats,milk,egg}','{dairy,egg,gluten}','{vegetarian}'),
('Day-Old Bread Panzanella','Crisp stale bread with juicy tomatoes and herbs.','Italian',15,3,
 '[{"name":"stale bread","quantity":"4 slices"},{"name":"tomatoes","quantity":"3"},{"name":"cucumber","quantity":"1"},{"name":"olive oil","quantity":"3 tbsp"}]',
 '["Cube and toast bread until crisp.","Chop tomatoes and cucumber; salt them.","Toss everything with oil and vinegar; rest 10 minutes."]',
 '{bread,tomato,cucumber,onion}','{gluten}','{vegetarian,vegan}'),
('Leftover Rice Vegetable Fried Rice','Chilled cooked rice is ideal for frying.','Asian',15,2,
 '[{"name":"cooked rice (chilled, under 24h)","quantity":"2 cups"},{"name":"vegetables","quantity":"1 cup"},{"name":"egg","quantity":"2"},{"name":"soy sauce","quantity":"1 tbsp"}]',
 '["Only use rice that was cooled quickly and refrigerated within 1 hour.","Scramble eggs and set aside.","Fry vegetables, add rice, heat until steaming hot throughout.","Return egg, season and serve."]',
 '{rice,egg,peas,carrot,vegetables,spring onion}','{egg,soy}','{vegetarian}'),
('Paneer & Spinach Bhurji','Quick protein-rich scramble for spinach and paneer.','Indian',20,2,
 '[{"name":"paneer","quantity":"200 g"},{"name":"spinach","quantity":"150 g"},{"name":"onion","quantity":"1"},{"name":"tomato","quantity":"1"}]',
 '["Sauté onion until golden.","Add tomato and spices; cook 3 minutes.","Add chopped spinach until wilted.","Crumble in paneer and heat through."]',
 '{paneer,spinach,onion,tomato}','{dairy}','{vegetarian}'),
('Yogurt & Fruit Smoothie','Uses yogurt nearing its date and soft fruit.','Breakfast',5,2,
 '[{"name":"yogurt","quantity":"1 cup"},{"name":"fruit","quantity":"1 cup"},{"name":"honey","quantity":"1 tsp"}]',
 '["Blend yogurt and fruit until smooth.","Sweeten to taste and serve immediately."]',
 '{yogurt,curd,banana,mango,berries,apple,fruit}','{dairy}','{vegetarian}'),
('Hearty Vegetable Lentil Soup','A big pot that absorbs wilting vegetables.','Comfort',40,4,
 '[{"name":"red lentils","quantity":"1 cup"},{"name":"carrots","quantity":"2"},{"name":"onion","quantity":"1"},{"name":"tomatoes","quantity":"2"}]',
 '["Sauté onion and carrot.","Add lentils, tomatoes and 1 litre water.","Simmer 25 minutes; blend partly.","Cool quickly and freeze extra portions."]',
 '{lentils,carrot,onion,tomato,celery,potato,vegetables}','{}','{vegetarian,vegan,gluten-free}'),
('Chicken & Vegetable Wraps','Uses cooked or fresh chicken within its date.','Fusion',25,3,
 '[{"name":"chicken breast","quantity":"300 g"},{"name":"tortillas","quantity":"3"},{"name":"lettuce","quantity":"1 cup"},{"name":"yogurt sauce","quantity":"4 tbsp"}]',
 '["Cook chicken to 74°C internal temperature.","Slice and wrap with vegetables and sauce."]',
 '{chicken,lettuce,tortilla,capsicum,tomato}','{gluten,dairy}','{}');

-- ===== Demo seeding =====
create or replace function public.seed_demo_workspace(_uid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare d date := current_date; li uuid; c1 uuid; c2 uuid; bread uuid;
begin
  insert into public.food_items(user_id,name,category,quantity,initial_quantity,unit,kg_per_unit,purchase_date,expiry_date,storage,price,daily_use,notes,is_demo) values
  (_uid,'Baby spinach','vegetables',200,250,'g',null,d-4,d+1,'fridge',60,null,'Opened bag',true),
  (_uid,'Greek yogurt','dairy',500,500,'g',null,d-6,d,'fridge',120,100,null,true),
  (_uid,'Paneer','dairy',200,200,'g',null,d-3,d+2,'fridge',95,null,null,true),
  (_uid,'Ripe bananas','fruits',5,6,'pcs',0.12,d-5,d+1,'counter',48,1,'Spotty — great for baking',true),
  (_uid,'Tomatoes','vegetables',1,1,'kg',null,d-2,d+4,'counter',40,0.15,null,true),
  (_uid,'Sourdough loaf','bakery',1,1,'pcs',0.6,d-2,d+2,'counter',180,null,null,true),
  (_uid,'Cooked basmati rice','cooked',3,3,'servings',0.2,d-1,d+1,'fridge',null,null,'Cooled and refrigerated within 1 hour',true),
  (_uid,'Chicken breast','meat',500,500,'g',null,d-1,d+1,'fridge',260,null,null,true),
  (_uid,'Carrots','vegetables',800,1000,'g',null,d-6,d+8,'fridge',50,null,null,true),
  (_uid,'Milk','dairy',1,1,'l',null,d-5,d-1,'fridge',66,0.5,'Past use-by date',true),
  (_uid,'Red lentils','grains',1,1,'kg',null,d-30,d+180,'pantry',140,null,null,true),
  (_uid,'Frozen peas','vegetables',500,500,'g',null,d-20,d+120,'freezer',90,null,null,true),
  (_uid,'Apples','fruits',6,6,'pcs',0.18,d-3,d+12,'fridge',150,1,null,true);

  insert into public.consumption_events(user_id,item_name,category,quantity,unit,kg,value,outcome,before_expiry,is_demo,occurred_at) values
  (_uid,'Broccoli','vegetables',400,'g',0.4,45,'consumed',true,true,now()-interval '1 day'),
  (_uid,'Whole wheat bread','bakery',1,'pcs',0.5,55,'consumed',true,true,now()-interval '3 days'),
  (_uid,'Curd','dairy',400,'g',0.4,40,'consumed',true,true,now()-interval '5 days'),
  (_uid,'Mangoes','fruits',3,'pcs',0.75,180,'consumed',true,true,now()-interval '9 days'),
  (_uid,'Leftover dal','cooked',2,'servings',0.5,null,'consumed',true,true,now()-interval '12 days'),
  (_uid,'Lettuce','vegetables',150,'g',0.15,30,'discarded',false,true,now()-interval '6 days'),
  (_uid,'Potatoes','vegetables',1,'kg',1,35,'consumed',true,true,now()-interval '16 days'),
  (_uid,'Paneer','dairy',200,'g',0.2,90,'consumed',true,true,now()-interval '20 days');

  -- the user's own demo listing, with simulated recipients
  insert into public.rescue_listings(donor_id,donor_name,title,description,category,quantity_total,quantity_available,unit,kg_per_unit,pickup_deadline,location,pickup_instructions,storage_conditions,allergens,status,is_demo,created_at)
  values (_uid,'You (demo)','Surplus party sandwiches (demo)','Vegetarian sandwiches from a weekend event, packed and refrigerated.','cooked',20,6,'servings',0.25,now()+interval '1 day','Your address (demo)','Ring the bell at the side gate.','Refrigerated below 5°C','gluten, dairy','available',true,now()-interval '1 day')
  returning id into li;
  insert into public.rescue_claims(listing_id,claimant_id,claimant_label,quantity,status,is_demo,created_at) values
    (li,null,'Simulated recipient: student hostel (demo)',8,'completed',true,now()-interval '20 hours') returning id into c1;
  insert into public.rescue_claims(listing_id,claimant_id,claimant_label,quantity,status,is_demo) values
    (li,null,'Simulated recipient: community kitchen (demo)',6,'claimed',true) returning id into c2;
  insert into public.donation_events(claim_id,listing_id,donor_id,recipient_id,item_name,category,quantity,unit,kg,is_demo,occurred_at)
    values (c1,li,_uid,null,'Surplus party sandwiches (demo)','cooked',8,'servings',2,true,now()-interval '18 hours');

  insert into public.activity_events(user_id,type,message,is_demo,created_at) values
  (_uid,'demo','Demo workspace created with sample inventory and history',true,now()),
  (_uid,'donation_completed','Handover completed: 8 servings of party sandwiches (demo)',true,now()-interval '18 hours'),
  (_uid,'consumed','Used 400 g of Broccoli (demo)',true,now()-interval '1 day');

  -- refresh shared demo marketplace listings whose deadline passed
  perform set_config('wastewise.rpc','on', true);
  update public.rescue_claims set status='cancelled' where status in ('claimed','pickup_confirmed') and listing_id in
    (select id from public.rescue_listings where donor_id is null and is_demo and pickup_deadline <= now());
  update public.rescue_listings set quantity_available = quantity_total, status='available',
    pickup_deadline = now() + ((1 + (abs(hashtext(id::text)) % 4)) || ' days')::interval
  where donor_id is null and is_demo and pickup_deadline <= now();
end $$;
revoke execute on function public.seed_demo_workspace(uuid) from public, anon, authenticated;

create or replace function public.reset_demo_workspace()
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid();
begin
  if _uid is null then raise exception 'Not authenticated'; end if;
  delete from public.rescue_listings where donor_id = _uid and is_demo;
  delete from public.consumption_events where user_id = _uid and is_demo;
  delete from public.food_items where user_id = _uid and is_demo;
  delete from public.activity_events where user_id = _uid and is_demo;
  perform public.seed_demo_workspace(_uid);
end $$;

create or replace function public.clear_demo_workspace()
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid();
begin
  if _uid is null then raise exception 'Not authenticated'; end if;
  delete from public.rescue_listings where donor_id = _uid and is_demo;
  delete from public.consumption_events where user_id = _uid and is_demo;
  delete from public.food_items where user_id = _uid and is_demo;
  delete from public.activity_events where user_id = _uid and is_demo;
end $$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1), 'Food Saver'));
  insert into public.user_preferences(user_id) values (new.id);
  perform public.seed_demo_workspace(new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- shared demo marketplace listings (no donor account; clearly labelled)
insert into public.rescue_listings(donor_id,donor_name,title,description,category,quantity_total,quantity_available,unit,kg_per_unit,prepared_at,pickup_deadline,location,pickup_instructions,storage_conditions,allergens,status,is_demo) values
(null,'Demo donor: Green Leaf Café','Assorted day-old pastries','Croissants and muffins baked yesterday, boxed.','bakery',40,40,'pcs',0.08,null,now()+interval '2 days','Indiranagar, Bengaluru (approx.)','Collect from the counter, mention WasteWise.','Room temperature, sealed boxes','gluten, dairy, egg, nuts','available',true),
(null,'Demo donor: FreshMart Grocery','Imperfect vegetables crate','Cosmetically imperfect carrots, capsicum and tomatoes.','vegetables',30,30,'kg',null,null,now()+interval '3 days','Koramangala 5th Block (approx.)','Back entrance loading bay, 4–7 pm.','Cool, dry crates','','available',true),
(null,'Demo donor: Annapurna Hostel Mess','Vegetable pulao (cooked)','Prepared at lunch, chilled within 1 hour of cooking.','cooked',60,60,'servings',0.3,now()-interval '2 hours',now()+interval '1 day','BTM Layout hostel block (approx.)','Bring your own containers.','Refrigerated below 5°C','','available',true),
(null,'Demo donor: Dairy Daily','Yogurt cups near best-before','Sealed 100 g yogurt cups, best-before in 3 days.','dairy',80,80,'pcs',0.1,null,now()+interval '2 days','HSR Layout (approx.)','Chilled bag required.','Refrigerated below 5°C','dairy','available',true),
(null,'Demo donor: Orchard Fruits','Bananas & apples surplus','Ripe fruit, ideal for immediate eating or baking.','fruits',25,25,'kg',null,null,now()+interval '4 days','Jayanagar 4th Block (approx.)','Ask for the WasteWise crate.','Room temperature','','available',true);
