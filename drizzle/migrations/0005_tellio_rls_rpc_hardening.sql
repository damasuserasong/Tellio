-- Lock down SECURITY DEFINER trigger and RLS helper functions from unauthenticated RPC invocation
REVOKE EXECUTE ON FUNCTION public.bump_thread() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.owns_link(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owns_link(uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.owns_thread(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owns_thread(uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_org_member(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid, text[]) TO authenticated, service_role;

-- Prevent arbitrary user_id probing in has_role while preserving RLS evaluation for anon & authenticated
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN _user_id IS NULL OR _user_id IS DISTINCT FROM auth.uid() THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = _role
    )
  END
$$;

-- Explicit deny policy on server-only rate_limit_events table (service_role bypasses RLS)
CREATE POLICY "No direct client access to rate_limit_events"
  ON public.rate_limit_events
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

-- Lock down internal migration bookkeeping table if created by scripts/migrate.mjs
CREATE TABLE IF NOT EXISTS public._tellio_migrations (
  filename text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._tellio_migrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._tellio_migrations FROM anon, authenticated;
CREATE POLICY "No client access to _tellio_migrations"
  ON public._tellio_migrations
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);
