CREATE OR REPLACE FUNCTION public.seed_demo_workspace(_uid uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare d date := current_date; li uuid; c1 uuid; c2 uuid; i int;
  names text[] := array['Tomatoes','Onions','Curd','Roti','Bananas','Dal','Rice','Spinach','Paneer','Poha'];
  cats text[] := array['vegetables','vegetables','dairy','bakery','fruits','cooked','cooked','vegetables','dairy','grains'];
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
  (_uid,'Apples','fruits',6,6,'pcs',0.18,d-3,d+12,'fridge',150,1,null,true),
  (_uid,'Idli batter','other',750,1000,'g',null,d-2,d+1,'fridge',70,null,'Fermented',true),
  (_uid,'Coriander','vegetables',100,100,'g',null,d-2,null,'fridge',15,null,'No expiry date entered',true);

  -- 30 days of history
  for i in 1..30 loop
    insert into public.consumption_events(user_id,item_name,category,quantity,unit,kg,value,outcome,before_expiry,is_demo,occurred_at)
    values (_uid, names[1 + (i % 10)], cats[1 + (i % 10)], 0.3 + (i % 4) * 0.2, 'kg', 0.3 + (i % 4) * 0.2, 20 + (i % 5) * 15,
      case when i % 7 = 0 then 'discarded' else 'consumed' end, i % 7 <> 0, true, now() - (i || ' days')::interval);
  end loop;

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
  (_uid,'demo','Demo workspace created with sample inventory and 30 days of history',true,now()),
  (_uid,'donation_completed','Handover completed: 8 servings of party sandwiches (demo)',true,now()-interval '18 hours'),
  (_uid,'consumed','Used 0.5 kg of Tomatoes (demo)',true,now()-interval '1 day');

  perform set_config('wastewise.rpc','on', true);
  update public.rescue_claims set status='cancelled' where status in ('claimed','pickup_confirmed') and claimant_id is not null and listing_id in
    (select id from public.rescue_listings where donor_id is null and is_demo and pickup_deadline <= now() and status in ('available','claimed'));
  update public.rescue_listings set quantity_available = quantity_total, status='available',
    pickup_deadline = now() + ((1 + (abs(hashtext(id::text)) % 4)) || ' days')::interval
  where donor_id is null and is_demo and pickup_deadline <= now() and status in ('available','claimed');
end $function$;

CREATE OR REPLACE FUNCTION public.clear_demo_workspace()
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _uid uuid := auth.uid();
begin
  if _uid is null then raise exception 'Not authenticated'; end if;
  perform set_config('wastewise.rpc','on', true);
  -- release this user's claims on shared demo listings
  update public.rescue_listings l set quantity_available = least(l.quantity_total, l.quantity_available + c.quantity), status = 'available'
    from public.rescue_claims c where c.listing_id = l.id and c.claimant_id = _uid and c.is_demo and c.status in ('claimed','pickup_confirmed') and l.donor_id is null;
  delete from public.donation_events where is_demo and (donor_id = _uid or recipient_id = _uid);
  delete from public.rescue_claims where is_demo and claimant_id = _uid;
  delete from public.rescue_claims where listing_id in (select id from public.rescue_listings where donor_id = _uid and is_demo);
  delete from public.rescue_listings where donor_id = _uid and is_demo;
  delete from public.consumption_events where user_id = _uid and is_demo;
  delete from public.food_items where user_id = _uid and is_demo;
  delete from public.activity_events where user_id = _uid and is_demo;
end $function$;

CREATE OR REPLACE FUNCTION public.reset_demo_workspace()
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _uid uuid := auth.uid();
begin
  if _uid is null then raise exception 'Not authenticated'; end if;
  perform public.clear_demo_workspace();
  perform public.seed_demo_workspace(_uid);
end $function$;