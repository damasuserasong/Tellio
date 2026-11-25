-- Tellio Phase 2 & 3 Complete Platform Schema (Pro, Business Suite, Notifications & Billing)
-- Preserves strict respondent privacy: zero raw IPs, zero fingerprints, and column-level hash isolation.

-- 1. Extend profiles with plan tier and custom branding
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'business')),
  ADD COLUMN IF NOT EXISTS theme_color text NOT NULL DEFAULT '#00C7B7';

-- 2. Organizations & Role-Based Memberships (Business Suite)
CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  logo_url text,
  brand_color text NOT NULL DEFAULT '#00C7B7',
  welcome_message text NOT NULL DEFAULT 'Share candid feedback with our team. Anonymous messages never record personal identifiers.',
  plan text NOT NULL DEFAULT 'business' CHECK (plan IN ('business')),
  retention_days integer NOT NULL DEFAULT 365 CHECK (retention_days BETWEEN 7 AND 3650),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'responder' CHECK (role IN ('admin', 'responder', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE OR REPLACE FUNCTION public.is_org_member(_org_id uuid, _roles text[] DEFAULT ARRAY['admin','responder','viewer'])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.memberships
    WHERE organization_id = _org_id
      AND user_id = auth.uid()
      AND role = ANY(_roles)
  )
$$;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.organizations TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.organizations TO authenticated;
GRANT ALL ON public.organizations TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.memberships TO authenticated;
GRANT ALL ON public.memberships TO service_role;

CREATE POLICY "Public reads organizations for sender pages" ON public.organizations
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Authenticated creates organizations" ON public.organizations
  FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "Org admins update organizations" ON public.organizations
  FOR UPDATE TO authenticated USING (public.is_org_member(id, ARRAY['admin'])) WITH CHECK (public.is_org_member(id, ARRAY['admin']));

CREATE POLICY "Members view org memberships" ON public.memberships
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Org admins manage memberships" ON public.memberships
  FOR ALL TO authenticated USING (public.is_org_member(organization_id, ARRAY['admin'])) WITH CHECK (public.is_org_member(organization_id, ARRAY['admin']));

-- 3. Structured Forms & Categories (Business Suite)
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#00C7B7',
  keywords text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, name)
);

CREATE TABLE IF NOT EXISTS public.form_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_templates ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT ALL ON public.categories TO service_role;
GRANT SELECT ON public.form_templates TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.form_templates TO authenticated;
GRANT ALL ON public.form_templates TO service_role;

CREATE POLICY "Org members read categories" ON public.categories
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Org admins manage categories" ON public.categories
  FOR ALL TO authenticated USING (public.is_org_member(organization_id, ARRAY['admin'])) WITH CHECK (public.is_org_member(organization_id, ARRAY['admin']));

CREATE POLICY "Public reads form templates for sender pages" ON public.form_templates
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Org admins manage form templates" ON public.form_templates
  FOR ALL TO authenticated USING (public.is_org_member(organization_id, ARRAY['admin'])) WITH CHECK (public.is_org_member(organization_id, ARRAY['admin']));

-- 4. Extend links, threads, and messages for Pro & Business workflows
ALTER TABLE public.links
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS form_id uuid REFERENCES public.form_templates(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS auto_pause_limit integer NOT NULL DEFAULT 60 CHECK (auto_pause_limit BETWEEN 5 AND 10000),
  ADD COLUMN IF NOT EXISTS default_continuity text NOT NULL DEFAULT 'continue' CHECK (default_continuity IN ('continue', 'new')),
  ADD COLUMN IF NOT EXISTS responder_voice text NOT NULL DEFAULT 'Team Response';

GRANT SELECT (id, owner_id, organization_id, form_id, slug, title, prompt, type, allowed_identities, access, feed_visibility, status, default_continuity, responder_voice, created_at) ON public.links TO anon;

ALTER TABLE public.threads
  ADD COLUMN IF NOT EXISTS workflow_status text NOT NULL DEFAULT 'new' CHECK (workflow_status IN ('new', 'in_progress', 'resolved')),
  ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';

GRANT SELECT (id, link_id, type, respondent_identity_id, public_label, owner_label, state, workflow_status, assigned_to, category_id, tags, owner_unread, pinned, last_message_at, created_at) ON public.threads TO authenticated;

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_sender_type_check;
ALTER TABLE public.messages
  ADD CONSTRAINT messages_sender_type_check CHECK (sender_type IN ('respondent', 'owner', 'member'));

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS responder_label text,
  ADD COLUMN IF NOT EXISTS form_response jsonb,
  ADD COLUMN IF NOT EXISTS moderation_score numeric(4,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

GRANT SELECT (id, thread_id, sender_type, responder_label, identity_id, body, form_response, reply_to_id, state, pinned, answered, deleted_at, created_at) ON public.messages TO anon;

CREATE INDEX IF NOT EXISTS messages_body_fts ON public.messages USING gin (to_tsvector('english', body));

-- Update ownership helpers so Organization members also pass RLS checks cleanly
CREATE OR REPLACE FUNCTION public.owns_link(_link_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.links l
    WHERE l.id = _link_id
      AND (
        l.owner_id = auth.uid()
        OR (l.organization_id IS NOT NULL AND public.is_org_member(l.organization_id))
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.owns_thread(_thread_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.threads t
    JOIN public.links l ON l.id = t.link_id
    WHERE t.id = _thread_id
      AND (
        l.owner_id = auth.uid()
        OR (l.organization_id IS NOT NULL AND public.is_org_member(l.organization_id))
      )
  )
$$;

-- 5. Escalation Rules, Audit Logs, Notifications & Subscriptions
CREATE TABLE IF NOT EXISTS public.escalation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  keywords text[] NOT NULL DEFAULT '{}',
  notify_emails text[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_label text NOT NULL DEFAULT '',
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_org_created ON public.audit_logs (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_prefs (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  push_enabled boolean NOT NULL DEFAULT true,
  email_enabled boolean NOT NULL DEFAULT true,
  digest_frequency text NOT NULL DEFAULT 'instant' CHECK (digest_frequency IN ('instant', 'daily', 'weekly', 'off')),
  quiet_hours_start text,
  quiet_hours_end text,
  show_message_preview boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan text NOT NULL CHECK (plan IN ('free', 'pro', 'business')),
  provider text NOT NULL CHECK (provider IN ('paystack', 'stripe', 'manual')),
  provider_ref text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'canceled', 'trialing')),
  current_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.escalation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_prefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.escalation_rules TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.notification_prefs TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.push_subscriptions TO authenticated;
GRANT SELECT ON public.subscriptions TO authenticated;

GRANT ALL ON public.escalation_rules, public.audit_logs, public.notification_prefs, public.push_subscriptions, public.subscriptions TO service_role;

CREATE POLICY "Org members view escalation rules" ON public.escalation_rules
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY "Org admins manage escalation rules" ON public.escalation_rules
  FOR ALL TO authenticated USING (public.is_org_member(organization_id, ARRAY['admin'])) WITH CHECK (public.is_org_member(organization_id, ARRAY['admin']));

CREATE POLICY "Org admins view audit logs" ON public.audit_logs
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id, ARRAY['admin']));
CREATE POLICY "Org members insert audit logs" ON public.audit_logs
  FOR INSERT TO authenticated WITH CHECK (public.is_org_member(organization_id));

CREATE POLICY "Users manage own notification prefs" ON public.notification_prefs
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users manage own push subscriptions" ON public.push_subscriptions
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users view own or org subscriptions" ON public.subscriptions
  FOR SELECT TO authenticated USING (
    owner_user_id = auth.uid()
    OR (organization_id IS NOT NULL AND public.is_org_member(organization_id, ARRAY['admin']))
  );
