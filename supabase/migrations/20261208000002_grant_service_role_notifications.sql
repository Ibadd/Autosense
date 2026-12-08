-- Grant explicit table privileges to service_role for Phase 7 Edge Functions
-- (send-test-notification and dispatch-scheduled-reminders).

GRANT ALL ON TABLE public.notification_preferences TO service_role;
GRANT ALL ON TABLE public.push_subscriptions TO service_role;
GRANT ALL ON TABLE public.notification_delivery_logs TO service_role;

GRANT SELECT ON TABLE public.vehicles TO service_role;
GRANT SELECT ON TABLE public.maintenance_schedules TO service_role;
GRANT SELECT ON TABLE public.maintenance_records TO service_role;
GRANT SELECT ON TABLE public.odometer_readings TO service_role;
