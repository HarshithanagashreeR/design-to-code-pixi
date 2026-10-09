CREATE TABLE public.centre_donations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  food_name text NOT NULL,
  category text NOT NULL,
  quantity numeric NOT NULL CHECK (quantity > 0),
  unit text NOT NULL,
  prepared_at timestamptz,
  storage text NOT NULL DEFAULT '',
  allergens text NOT NULL DEFAULT '',
  consume_by timestamptz,
  location_label text NOT NULL DEFAULT '',
  centre jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'preparing' CHECK (status IN ('preparing','contacting','accepted','planned','delivered','completed','cancelled')),
  contacted_at timestamptz,
  accepted boolean,
  delivery_at timestamptz,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.centre_donations TO authenticated;
GRANT ALL ON public.centre_donations TO service_role;
ALTER TABLE public.centre_donations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own centre donations" ON public.centre_donations FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER centre_donations_touch BEFORE UPDATE ON public.centre_donations FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();