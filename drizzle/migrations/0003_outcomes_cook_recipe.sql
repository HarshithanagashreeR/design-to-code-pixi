CREATE OR REPLACE FUNCTION public.record_item_outcome(_item uuid, _qty numeric, _outcome text)
 RETURNS food_items LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare it public.food_items; v_kg numeric; v_val numeric;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if _outcome not in ('consumed','discarded','donated') then raise exception 'Invalid outcome'; end if;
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
  values (auth.uid(), _outcome, (case _outcome when 'consumed' then 'Used ' when 'donated' then 'Donated (off-platform) ' else 'Discarded ' end) || _qty || ' ' || it.unit || ' of ' || it.name, jsonb_build_object('item_id', it.id));
  return it;
end $function$;

-- "I cooked this": deduct several items atomically
CREATE OR REPLACE FUNCTION public.cook_recipe(_title text, _lines jsonb)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare ln jsonb; n integer := 0;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if jsonb_typeof(_lines) <> 'array' or jsonb_array_length(_lines) = 0 then raise exception 'Nothing to deduct'; end if;
  for ln in select * from jsonb_array_elements(_lines) loop
    perform public.record_item_outcome((ln->>'item')::uuid, (ln->>'qty')::numeric, 'consumed');
    n := n + 1;
  end loop;
  insert into public.activity_events(user_id, type, message, meta) values (auth.uid(), 'cooked', 'Cooked ' || left(_title, 120), jsonb_build_object('lines', n));
  return n;
end $function$;
grant execute on function public.cook_recipe(text, jsonb) to authenticated;

create unique index if not exists donation_events_claim_uniq on public.donation_events(claim_id);