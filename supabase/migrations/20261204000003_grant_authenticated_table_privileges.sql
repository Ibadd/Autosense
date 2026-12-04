-- Grant table-level privileges to authenticated users so Row Level Security policies evaluate.
-- Unauthenticated (anon) users intentionally receive no access to user-owned tables.

grant usage on schema public to authenticated;

grant select, insert, update, delete on table public.user_profiles to authenticated;
grant select, insert, update, delete on table public.vehicles to authenticated;
grant select, insert, update, delete on table public.odometer_readings to authenticated;
grant select, insert, update, delete on table public.maintenance_schedules to authenticated;
grant select, insert, update, delete on table public.maintenance_records to authenticated;
