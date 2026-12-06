-- AutoSense Phase 6 Migration: Maintenance Templates, AI Diagnostic Sessions, and SaaS Plan/Usage Foundation
-- Follows strict per-user ownership isolation with RLS and explicit authenticated privileges.

-- 1. Plan tier groundwork on user_profiles
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS plan_tier TEXT NOT NULL DEFAULT 'free'
    CHECK (plan_tier IN ('free', 'pro'));

-- 2. User-verified reusable maintenance templates
CREATE TABLE IF NOT EXISTS public.maintenance_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0 AND char_length(name) <= 120),
  vehicle_make TEXT NULL CHECK (vehicle_make IS NULL OR char_length(vehicle_make) <= 80),
  vehicle_model TEXT NULL CHECK (vehicle_model IS NULL OR char_length(vehicle_model) <= 80),
  year_range TEXT NULL CHECK (year_range IS NULL OR char_length(year_range) <= 40),
  engine_notes TEXT NULL CHECK (engine_notes IS NULL OR char_length(engine_notes) <= 120),
  source_reference TEXT NOT NULL CHECK (char_length(trim(source_reference)) > 0 AND char_length(source_reference) <= 240),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_maintenance_templates_owner_updated
  ON public.maintenance_templates (owner_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_maintenance_templates_updated_at ON public.maintenance_templates;
CREATE TRIGGER trg_maintenance_templates_updated_at
  BEFORE UPDATE ON public.maintenance_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.maintenance_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own maintenance templates" ON public.maintenance_templates;
CREATE POLICY "Users can view their own maintenance templates"
  ON public.maintenance_templates
  FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert their own maintenance templates" ON public.maintenance_templates;
CREATE POLICY "Users can insert their own maintenance templates"
  ON public.maintenance_templates
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own maintenance templates" ON public.maintenance_templates;
CREATE POLICY "Users can update their own maintenance templates"
  ON public.maintenance_templates
  FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own maintenance templates" ON public.maintenance_templates;
CREATE POLICY "Users can delete their own maintenance templates"
  ON public.maintenance_templates
  FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

REVOKE ALL ON TABLE public.maintenance_templates FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.maintenance_templates TO authenticated;

-- 3. Safety-controlled AI diagnostic triage sessions
CREATE TABLE IF NOT EXISTS public.diagnostic_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL,
  linked_obd_session_id UUID NULL REFERENCES public.obd_import_sessions (id) ON DELETE SET NULL,
  symptoms TEXT NOT NULL CHECK (char_length(trim(symptoms)) > 0 AND char_length(symptoms) <= 2000),
  symptom_tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  driving_context TEXT NULL CHECK (driving_context IS NULL OR char_length(driving_context) <= 400),
  safety_triage TEXT NOT NULL CHECK (safety_triage IN ('stop_driving_now', 'inspect_soon', 'monitor_and_plan')),
  dtc_codes TEXT[] NOT NULL DEFAULT '{}'::text[],
  deterministic_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_result JSONB NOT NULL DEFAULT '{}'::jsonb,
  model_used TEXT NULL CHECK (model_used IS NULL OR char_length(model_used) <= 80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT diagnostic_sessions_vehicle_owner_fkey
    FOREIGN KEY (vehicle_id, owner_id)
    REFERENCES public.vehicles (id, owner_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_diagnostic_sessions_owner_vehicle_created
  ON public.diagnostic_sessions (owner_id, vehicle_id, created_at DESC);

ALTER TABLE public.diagnostic_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own diagnostic sessions" ON public.diagnostic_sessions;
CREATE POLICY "Users can view their own diagnostic sessions"
  ON public.diagnostic_sessions
  FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert their own diagnostic sessions" ON public.diagnostic_sessions;
CREATE POLICY "Users can insert their own diagnostic sessions"
  ON public.diagnostic_sessions
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own diagnostic sessions" ON public.diagnostic_sessions;
CREATE POLICY "Users can update their own diagnostic sessions"
  ON public.diagnostic_sessions
  FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own diagnostic sessions" ON public.diagnostic_sessions;
CREATE POLICY "Users can delete their own diagnostic sessions"
  ON public.diagnostic_sessions
  FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

REVOKE ALL ON TABLE public.diagnostic_sessions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.diagnostic_sessions TO authenticated;

-- 4. AI usage logs for transparent quota & SaaS readiness
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  feature TEXT NOT NULL CHECK (
    feature IN ('smart_service_entry', 'extract_receipt', 'maintenance_insights', 'vehicle_diagnostics')
  ),
  model_used TEXT NULL CHECK (model_used IS NULL OR char_length(model_used) <= 80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_owner_created
  ON public.ai_usage_logs (owner_id, created_at DESC);

ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own AI usage logs" ON public.ai_usage_logs;
CREATE POLICY "Users can view their own AI usage logs"
  ON public.ai_usage_logs
  FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert their own AI usage logs" ON public.ai_usage_logs;
CREATE POLICY "Users can insert their own AI usage logs"
  ON public.ai_usage_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own AI usage logs" ON public.ai_usage_logs;
CREATE POLICY "Users can delete their own AI usage logs"
  ON public.ai_usage_logs
  FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

REVOKE ALL ON TABLE public.ai_usage_logs FROM anon;
GRANT SELECT, INSERT, DELETE ON TABLE public.ai_usage_logs TO authenticated;
