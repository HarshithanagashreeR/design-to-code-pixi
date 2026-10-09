ALTER TABLE public.food_items ADD COLUMN IF NOT EXISTS visual_condition text NOT NULL DEFAULT 'cannot_tell' CHECK (visual_condition IN ('looks_fresh','showing_aging','visible_spoilage','cannot_tell'));
ALTER TABLE public.food_items ADD COLUMN IF NOT EXISTS visual_observations text[] NOT NULL DEFAULT '{}';

-- Hard rule: visibly spoiled food can never be usable stock (so never cooked, never listed for donation)
CREATE OR REPLACE FUNCTION public.block_spoiled_stock() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
begin
  if new.visual_condition = 'visible_spoilage' and new.status = 'active' then
    raise exception 'Visible spoilage detected. This item cannot be added as usable stock — discard it.';
  end if;
  return new;
end $$;
CREATE TRIGGER b_spoiled BEFORE INSERT OR UPDATE ON public.food_items FOR EACH ROW EXECUTE FUNCTION public.block_spoiled_stock();

CREATE OR REPLACE FUNCTION public.block_spoiled_listing() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
begin
  if new.food_item_id is not null and exists (select 1 from public.food_items where id = new.food_item_id and visual_condition = 'visible_spoilage') then
    raise exception 'Visibly spoiled food cannot be listed for donation';
  end if;
  return new;
end $$;
CREATE TRIGGER b_spoiled_listing BEFORE INSERT OR UPDATE ON public.rescue_listings FOR EACH ROW EXECUTE FUNCTION public.block_spoiled_listing();

-- Record a spoiled scan as discarded waste (no stock created)
CREATE OR REPLACE FUNCTION public.discard_spoiled_scan(_name text, _category text, _qty numeric, _unit text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if _qty is null or _qty <= 0 then raise exception 'Quantity must be positive'; end if;
  insert into public.consumption_events(user_id, item_name, category, quantity, unit, kg, outcome, before_expiry)
  values (auth.uid(), left(_name, 80), _category, _qty, _unit, public.to_kg(_qty, _unit, null), 'discarded', null);
  insert into public.activity_events(user_id, type, message, meta) values (auth.uid(), 'discarded', 'Discarded visibly spoiled ' || left(_name, 80) || ' (from scan)', '{}'::jsonb);
end $$;
REVOKE EXECUTE ON FUNCTION public.discard_spoiled_scan(text, text, numeric, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.discard_spoiled_scan(text, text, numeric, text) TO authenticated;

CREATE TABLE public.scan_corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  detected_name text NOT NULL,
  corrected_name text NOT NULL,
  field text NOT NULL CHECK (field IN ('name','category')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.scan_corrections TO authenticated;
GRANT ALL ON public.scan_corrections TO service_role;
ALTER TABLE public.scan_corrections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own corrections read" ON public.scan_corrections FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own corrections insert" ON public.scan_corrections FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own corrections delete" ON public.scan_corrections FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX scan_corrections_user_idx ON public.scan_corrections(user_id, created_at DESC);

CREATE TABLE public.scan_detections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  detected_name text NOT NULL,
  edited boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.scan_detections TO authenticated;
GRANT ALL ON public.scan_detections TO service_role;
ALTER TABLE public.scan_detections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own detections read" ON public.scan_detections FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own detections insert" ON public.scan_detections FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);