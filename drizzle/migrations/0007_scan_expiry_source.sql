DO $$ BEGIN CREATE TYPE public.expiry_source AS ENUM ('label','calculated','estimated','manual'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE public.food_items ADD COLUMN IF NOT EXISTS expiry_source public.expiry_source NOT NULL DEFAULT 'manual';
ALTER TABLE public.food_items ADD COLUMN IF NOT EXISTS scan_confidence numeric;
ALTER TABLE public.food_items ADD COLUMN IF NOT EXISTS label_raw_text text;