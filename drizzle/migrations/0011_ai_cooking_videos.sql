CREATE TABLE public.ai_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  dish_key text NOT NULL,
  dish text NOT NULL,
  prompt text NOT NULL,
  provider text NOT NULL DEFAULT 'veo',
  model text NOT NULL,
  operation_name text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed')),
  storage_path text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.ai_videos TO authenticated;
GRANT ALL ON public.ai_videos TO service_role;
ALTER TABLE public.ai_videos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own videos read" ON public.ai_videos FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX ai_videos_user_dish ON public.ai_videos(user_id, dish_key, created_at DESC);
CREATE POLICY "own cooking videos read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'cooking-videos' AND (storage.foldername(name))[1] = auth.uid()::text);