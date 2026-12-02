-- Tellio Platform Admin CMS, Dynamic Packages & Entitlements, Prompts, Legal Docs, and Audit Trail
-- Maintains strict respondent anonymity: admins manage packages, content, and registered accounts only.

-- Allow admin-created custom package slugs on profiles and subscriptions
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_plan_check;
ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_plan_check;

-- 1. Dynamic Subscription Packages & Feature Entitlements
CREATE TABLE IF NOT EXISTS public.platform_plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  badge_text text,
  cta_label text NOT NULL DEFAULT 'Get started',
  is_highlighted boolean NOT NULL DEFAULT false,
  is_public boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  price_ghs_monthly integer NOT NULL DEFAULT 0,
  price_ghs_yearly integer NOT NULL DEFAULT 0,
  price_usd_monthly integer NOT NULL DEFAULT 0,
  price_usd_yearly integer NOT NULL DEFAULT 0,
  paystack_plan_monthly text,
  paystack_plan_yearly text,
  stripe_price_monthly text,
  stripe_price_yearly text,
  marketing_features jsonb NOT NULL DEFAULT '[]'::jsonb,
  entitlements jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Singleton Platform Settings (Hero, Announcement Banner, Global Safety & Helplines)
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY DEFAULT 'singleton',
  announcement_enabled boolean NOT NULL DEFAULT false,
  announcement_text text NOT NULL DEFAULT '',
  announcement_link_label text NOT NULL DEFAULT '',
  announcement_link_url text NOT NULL DEFAULT '',
  hero_badge text NOT NULL DEFAULT 'Zero fake messages • Zero paid reveals • PWA ready',
  hero_headline_prefix text NOT NULL DEFAULT 'Your voice,',
  hero_headline_accent text NOT NULL DEFAULT 'your terms.',
  hero_subheadline text NOT NULL DEFAULT 'Tellio gives individuals, creators, and organizations a trusted link for honest two-way conversations. Senders never need an account and choose how they appear: anonymous, under a chosen name, or under their real name.',
  global_blocked_keywords text[] NOT NULL DEFAULT '{}',
  rate_limit_ip_5m integer NOT NULL DEFAULT 20 CHECK (rate_limit_ip_5m BETWEEN 3 AND 1000),
  rate_limit_device_5m integer NOT NULL DEFAULT 10 CHECK (rate_limit_device_5m BETWEEN 2 AND 500),
  helplines jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Global Prompt Dice Templates
CREATE TABLE IF NOT EXISTS public.platform_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  text text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Versioned Trust & Legal Documents
CREATE TABLE IF NOT EXISTS public.platform_legal_docs (
  slug text PRIMARY KEY CHECK (slug IN ('anonymity', 'privacy', 'terms')),
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  version text NOT NULL DEFAULT '1.0',
  effective_date text NOT NULL DEFAULT 'November 2026',
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Immutable Platform Admin Audit Trail
CREATE TABLE IF NOT EXISTS public.platform_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_label text NOT NULL DEFAULT '',
  section text NOT NULL,
  action text NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS platform_audit_logs_created ON public.platform_audit_logs (created_at DESC);

-- Enable RLS
ALTER TABLE public.platform_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_legal_docs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_audit_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.platform_plans, public.platform_settings, public.platform_prompts, public.platform_legal_docs TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.platform_plans, public.platform_settings, public.platform_prompts, public.platform_legal_docs TO authenticated;
GRANT SELECT, INSERT ON public.platform_audit_logs TO authenticated;
GRANT ALL ON public.platform_plans, public.platform_settings, public.platform_prompts, public.platform_legal_docs, public.platform_audit_logs TO service_role;

CREATE POLICY "Public reads active platform plans" ON public.platform_plans
  FOR SELECT TO anon, authenticated USING (is_public = true OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins manage platform plans" ON public.platform_plans
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Public reads platform settings" ON public.platform_settings
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins manage platform settings" ON public.platform_settings
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Public reads active platform prompts" ON public.platform_prompts
  FOR SELECT TO anon, authenticated USING (active = true OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins manage platform prompts" ON public.platform_prompts
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Public reads legal docs" ON public.platform_legal_docs
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins manage legal docs" ON public.platform_legal_docs
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins read platform audit logs" ON public.platform_audit_logs
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins insert platform audit logs" ON public.platform_audit_logs
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
