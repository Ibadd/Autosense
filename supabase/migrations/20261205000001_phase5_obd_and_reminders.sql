-- AutoSense Phase 5 Migration: OBD-II CSV import sessions and reminder preferences
-- Follows strict per-user ownership isolation with RLS and explicit authenticated privileges.

-- 1. Optional reminder preferences on user_profiles
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS reminders_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS browser_notifications_enabled BOOLEAN NOT NULL DEFAULT false;

-- 2. OBD-II CSV import sessions table
CREATE TABLE IF NOT EXISTS public.obd_import_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid(),
  vehicle_id UUID NOT NULL,
  file_name TEXT NOT NULL CHECK (char_length(trim(file_name)) > 0 AND char_length(file_name) <= 200),
  source_app TEXT NULL CHECK (source_app IS NULL OR char_length(source_app) <= 80),
  recorded_at DATE NOT NULL,
  row_count INTEGER NOT NULL CHECK (row_count >= 0 AND row_count <= 1000000),
  dtc_codes TEXT[] NOT NULL DEFAULT '{}'::text[],
  summary_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  samples JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT obd_import_sessions_vehicle_owner_fkey
    FOREIGN KEY (vehicle_id, owner_id)
    REFERENCES public.vehicles (id, owner_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_obd_import_sessions_owner_vehicle_date
  ON public.obd_import_sessions (owner_id, vehicle_id, recorded_at DESC, created_at DESC);

ALTER TABLE public.obd_import_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own OBD sessions" ON public.obd_import_sessions;
CREATE POLICY "Users can view their own OBD sessions"
  ON public.obd_import_sessions
  FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert their own OBD sessions" ON public.obd_import_sessions;
CREATE POLICY "Users can insert their own OBD sessions"
  ON public.obd_import_sessions
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own OBD sessions" ON public.obd_import_sessions;
CREATE POLICY "Users can update their own OBD sessions"
  ON public.obd_import_sessions
  FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own OBD sessions" ON public.obd_import_sessions;
CREATE POLICY "Users can delete their own OBD sessions"
  ON public.obd_import_sessions
  FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

-- Explicit table privileges for authenticated role (PostgreSQL evaluates GRANT before RLS)
REVOKE ALL ON TABLE public.obd_import_sessions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.obd_import_sessions TO authenticated;
