-- AutoSense Phase 7 Migration: Proactive Notifications (Web Push VAPID + Brevo Email)
-- Follows strict per-user ownership isolation with RLS and explicit authenticated privileges.

-- 1. Per-user proactive notification preferences
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id UUID PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  web_push_enabled BOOLEAN NOT NULL DEFAULT false,
  email_enabled BOOLEAN NOT NULL DEFAULT false,
  notify_days_before INTEGER[] NOT NULL DEFAULT ARRAY[7, 1]
    CHECK (cardinality(notify_days_before) <= 10),
  notify_km_before INTEGER NOT NULL DEFAULT 500
    CHECK (notify_km_before >= 0 AND notify_km_before <= 50000),
  preferred_hour_wib INTEGER NOT NULL DEFAULT 8
    CHECK (preferred_hour_wib >= 0 AND preferred_hour_wib <= 23),
  preferred_language TEXT NOT NULL DEFAULT 'id'
    CHECK (preferred_language IN ('en', 'id')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_notification_preferences_updated_at ON public.notification_preferences;
CREATE TRIGGER trg_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own notification preferences" ON public.notification_preferences;
CREATE POLICY "Users can view their own notification preferences"
  ON public.notification_preferences
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert their own notification preferences" ON public.notification_preferences;
CREATE POLICY "Users can insert their own notification preferences"
  ON public.notification_preferences
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own notification preferences" ON public.notification_preferences;
CREATE POLICY "Users can update their own notification preferences"
  ON public.notification_preferences
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own notification preferences" ON public.notification_preferences;
CREATE POLICY "Users can delete their own notification preferences"
  ON public.notification_preferences
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON TABLE public.notification_preferences FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notification_preferences TO authenticated;

-- 2. Per-user Web Push subscriptions (VAPID)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL
    CHECK (char_length(trim(endpoint)) > 0 AND char_length(endpoint) <= 2048),
  p256dh TEXT NOT NULL
    CHECK (char_length(trim(p256dh)) > 0 AND char_length(p256dh) <= 512),
  auth TEXT NOT NULL
    CHECK (char_length(trim(auth)) > 0 AND char_length(auth) <= 256),
  user_agent TEXT NULL
    CHECK (user_agent IS NULL OR char_length(user_agent) <= 512),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_user_endpoint_unique UNIQUE (user_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_last_used
  ON public.push_subscriptions (user_id, last_used_at DESC);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can view their own push subscriptions"
  ON public.push_subscriptions
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert their own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can insert their own push subscriptions"
  ON public.push_subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can update their own push subscriptions"
  ON public.push_subscriptions
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can delete their own push subscriptions"
  ON public.push_subscriptions
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON TABLE public.push_subscriptions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscriptions TO authenticated;

-- 3. Notification delivery logs with anti-spam deduplication
CREATE TABLE IF NOT EXISTS public.notification_delivery_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  vehicle_id UUID NULL REFERENCES public.vehicles (id) ON DELETE SET NULL,
  schedule_id UUID NULL REFERENCES public.maintenance_schedules (id) ON DELETE SET NULL,
  reminder_key TEXT NULL
    CHECK (reminder_key IS NULL OR char_length(reminder_key) <= 200),
  channel TEXT NOT NULL
    CHECK (channel IN ('web_push', 'email')),
  trigger_type TEXT NOT NULL
    CHECK (trigger_type IN ('h-7', 'h-1', 'km_threshold', 'test')),
  dedupe_key TEXT NOT NULL UNIQUE
    CHECK (char_length(trim(dedupe_key)) > 0 AND char_length(dedupe_key) <= 255),
  status TEXT NOT NULL
    CHECK (status IN ('sent', 'failed', 'skipped')),
  error_message TEXT NULL
    CHECK (error_message IS NULL OR char_length(error_message) <= 1000),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_delivery_logs_user_sent_at
  ON public.notification_delivery_logs (user_id, sent_at DESC);

ALTER TABLE public.notification_delivery_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own notification delivery logs" ON public.notification_delivery_logs;
CREATE POLICY "Users can view their own notification delivery logs"
  ON public.notification_delivery_logs
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON TABLE public.notification_delivery_logs FROM anon;
GRANT SELECT ON TABLE public.notification_delivery_logs TO authenticated;
