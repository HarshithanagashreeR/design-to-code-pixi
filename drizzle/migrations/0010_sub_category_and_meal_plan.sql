ALTER TABLE public.food_items ADD COLUMN IF NOT EXISTS sub_category text NOT NULL DEFAULT 'other'
  CHECK (sub_category IN ('leafy_greens','root_vegetables','gourds','other_vegetables','fruits','dairy','grains_pulses','bakery','cooked','other'));
UPDATE public.food_items SET sub_category = CASE category WHEN 'vegetables' THEN 'other_vegetables' WHEN 'fruits' THEN 'fruits' WHEN 'dairy' THEN 'dairy' WHEN 'grains' THEN 'grains_pulses' WHEN 'bakery' THEN 'bakery' WHEN 'cooked' THEN 'cooked' ELSE 'other' END WHERE sub_category = 'other';

CREATE TYPE public.meal_slot AS ENUM ('breakfast','lunch','dinner');
CREATE TYPE public.meal_status AS ENUM ('planned','cooked','skipped');
CREATE TABLE public.meal_plan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  plan_date date NOT NULL,
  meal_slot public.meal_slot NOT NULL,
  dish_name text NOT NULL,
  items_used jsonb NOT NULL DEFAULT '[]'::jsonb,
  status public.meal_status NOT NULL DEFAULT 'planned',
  recipe_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX meal_plan_user_date ON public.meal_plan(user_id, plan_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meal_plan TO authenticated;
GRANT ALL ON public.meal_plan TO service_role;
ALTER TABLE public.meal_plan ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own plan read" ON public.meal_plan FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own plan insert" ON public.meal_plan FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own plan update" ON public.meal_plan FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own plan delete" ON public.meal_plan FOR DELETE TO authenticated USING (auth.uid() = user_id);