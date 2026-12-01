CREATE TABLE public.blog_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  excerpt text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  category text NOT NULL CHECK (category IN ('Technology', 'Education', 'STEM', 'AI', 'Innovation', 'Opportunities')),
  tags text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  ai_generated boolean NOT NULL DEFAULT false,
  generated_on date,
  published_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT blog_posts_published_at_required CHECK (status <> 'published' OR published_at IS NOT NULL)
);
GRANT SELECT ON public.blog_posts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blog_posts TO authenticated;
GRANT ALL ON public.blog_posts TO service_role;
ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Visitors read published posts and admins manage all posts" ON public.blog_posts
  FOR SELECT TO anon, authenticated
  USING (status = 'published' OR (select private.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins create blog posts" ON public.blog_posts
  FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins update blog posts" ON public.blog_posts
  FOR UPDATE TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((select private.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins delete blog posts" ON public.blog_posts
  FOR DELETE TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE INDEX blog_posts_public_feed_idx ON public.blog_posts (published_at DESC) WHERE status = 'published';
CREATE UNIQUE INDEX blog_posts_one_generated_per_day_idx ON public.blog_posts (generated_on) WHERE ai_generated AND generated_on IS NOT NULL;

CREATE TABLE public.blog_generation_control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  generation_enabled boolean NOT NULL DEFAULT true,
  paused_reason text,
  lock_until timestamptz,
  last_generated_on date,
  last_run_at timestamptz,
  last_error text,
  rate_limit_failures integer NOT NULL DEFAULT 0 CHECK (rate_limit_failures >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.blog_generation_control TO authenticated;
GRANT ALL ON public.blog_generation_control TO service_role;
ALTER TABLE public.blog_generation_control ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage blog generation settings" ON public.blog_generation_control
  FOR ALL TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((select private.has_role((select auth.uid()), 'admin'::public.app_role)));
INSERT INTO public.blog_generation_control (singleton) VALUES (true);