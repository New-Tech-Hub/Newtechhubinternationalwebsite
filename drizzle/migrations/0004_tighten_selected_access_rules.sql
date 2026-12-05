DROP POLICY "Anyone can insert page views" ON public.page_views;
CREATE POLICY "Anonymous visitors can insert page views"
  ON public.page_views FOR INSERT TO anon
  WITH CHECK (user_id IS NULL);
CREATE POLICY "Users can insert their own page views"
  ON public.page_views FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY "Anyone can insert activity events" ON public.activity_events;
CREATE POLICY "Anonymous visitors can insert activity events"
  ON public.activity_events FOR INSERT TO anon
  WITH CHECK (user_id IS NULL);
CREATE POLICY "Users can insert their own activity events"
  ON public.activity_events FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY "Anyone can view forum posts" ON public.forum_posts;
DROP POLICY "Admins can manage all posts" ON public.forum_posts;
CREATE POLICY "Authors and admins can view forum posts"
  ON public.forum_posts FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );
ALTER POLICY "Authenticated users can create posts" ON public.forum_posts
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR (SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );
ALTER POLICY "Users can update their own posts" ON public.forum_posts
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR (SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );
CREATE POLICY "Admins can delete forum posts"
  ON public.forum_posts FOR DELETE TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY "Admins can manage instructor profiles" ON public.instructor_profiles;
ALTER POLICY "Anyone can view instructor profiles" ON public.instructor_profiles
  RENAME TO "Owners and admins can view instructor profiles";
ALTER POLICY "Owners and admins can view instructor profiles" ON public.instructor_profiles
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );
ALTER POLICY "Instructors can update their own profile" ON public.instructor_profiles
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR (SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );
CREATE POLICY "Admins can create instructor profiles"
  ON public.instructor_profiles FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can delete instructor profiles"
  ON public.instructor_profiles FOR DELETE TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)));