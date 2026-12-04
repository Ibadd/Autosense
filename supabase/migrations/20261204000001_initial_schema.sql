-- AutoSense Initial Database Schema & Row Level Security
-- Milestone: Phase 1 — Core Application
-- Reference: docs/PROJECT_MASTER_PLAN.md & docs/ADR-001-foundation-and-schema.md

-- ============================================================================
-- 1. Shared trigger helpers
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. Tables
-- ============================================================================

create table public.user_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  default_currency text not null default 'USD'
    check (char_length(btrim(default_currency)) between 3 and 10),
  default_due_soon_km integer not null default 500
    check (default_due_soon_km >= 0),
  default_due_soon_days integer not null default 14
    check (default_due_soon_days >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  make text not null check (char_length(btrim(make)) > 0),
  model text not null check (char_length(btrim(model)) > 0),
  model_year integer check (model_year is null or (model_year between 1900 and 2100)),
  nickname text,
  license_plate text,
  variant text,
  engine text,
  transmission text,
  fuel_type text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.maintenance_schedules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  item_name text not null check (char_length(btrim(item_name)) > 0),
  category text,
  interval_km integer check (interval_km is null or interval_km > 0),
  interval_months integer check (interval_months is null or interval_months > 0),
  due_soon_threshold_km integer check (due_soon_threshold_km is null or due_soon_threshold_km >= 0),
  due_soon_threshold_days integer check (due_soon_threshold_days is null or due_soon_threshold_days >= 0),
  baseline_last_service_date date,
  baseline_last_service_odometer_km integer
    check (baseline_last_service_odometer_km is null or baseline_last_service_odometer_km >= 0),
  schedule_source_note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, owner_id) references public.vehicles (id, owner_id) on delete cascade
);

create table public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  maintenance_schedule_id uuid references public.maintenance_schedules (id) on delete set null,
  service_date date not null,
  odometer_km integer check (odometer_km is null or odometer_km >= 0),
  title text not null check (char_length(btrim(title)) > 0),
  category text,
  description text,
  workshop_name text,
  cost_amount numeric(14, 2) check (cost_amount is null or cost_amount >= 0),
  currency_code text check (currency_code is null or char_length(btrim(currency_code)) between 3 and 10),
  is_completed boolean not null default true,
  receipt_path text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (vehicle_id, owner_id) references public.vehicles (id, owner_id) on delete cascade
);

create table public.odometer_readings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null,
  maintenance_record_id uuid references public.maintenance_records (id) on delete set null,
  reading_date date not null,
  odometer_km integer not null check (odometer_km >= 0),
  source text not null default 'manual' check (source in ('manual', 'service_record', 'import')),
  notes text,
  created_at timestamptz not null default now(),
  foreign key (vehicle_id, owner_id) references public.vehicles (id, owner_id) on delete cascade
);

-- ============================================================================
-- 3. Cross-table ownership consistency triggers
-- ============================================================================

create or replace function public.ensure_schedule_matches_vehicle()
returns trigger
language plpgsql
as $$
begin
  if new.maintenance_schedule_id is not null then
    if not exists (
      select 1
      from public.maintenance_schedules s
      where s.id = new.maintenance_schedule_id
        and s.vehicle_id = new.vehicle_id
        and s.owner_id = new.owner_id
    ) then
      raise exception 'maintenance_schedule_id must belong to the same vehicle and owner';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.ensure_record_matches_vehicle()
returns trigger
language plpgsql
as $$
begin
  if new.maintenance_record_id is not null then
    if not exists (
      select 1
      from public.maintenance_records r
      where r.id = new.maintenance_record_id
        and r.vehicle_id = new.vehicle_id
        and r.owner_id = new.owner_id
    ) then
      raise exception 'maintenance_record_id must belong to the same vehicle and owner';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

create trigger trg_vehicles_updated_at
  before update on public.vehicles
  for each row execute function public.set_updated_at();

create trigger trg_maintenance_schedules_updated_at
  before update on public.maintenance_schedules
  for each row execute function public.set_updated_at();

create trigger trg_maintenance_records_updated_at
  before update on public.maintenance_records
  for each row execute function public.set_updated_at();

create trigger trg_maintenance_records_schedule_match
  before insert or update on public.maintenance_records
  for each row execute function public.ensure_schedule_matches_vehicle();

create trigger trg_odometer_readings_record_match
  before insert or update on public.odometer_readings
  for each row execute function public.ensure_record_matches_vehicle();

-- Automatically provision a user_profiles row on new auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 4. Indexes
-- ============================================================================

create index idx_vehicles_owner_id
  on public.vehicles (owner_id, created_at desc);

create index idx_odometer_readings_vehicle_latest
  on public.odometer_readings (vehicle_id, reading_date desc, odometer_km desc, created_at desc);

create index idx_odometer_readings_owner_id
  on public.odometer_readings (owner_id);

create index idx_maintenance_schedules_vehicle_id
  on public.maintenance_schedules (vehicle_id);

create index idx_maintenance_schedules_owner_id
  on public.maintenance_schedules (owner_id);

create index idx_maintenance_records_vehicle_date
  on public.maintenance_records (vehicle_id, service_date desc, created_at desc);

create index idx_maintenance_records_schedule_date
  on public.maintenance_records (maintenance_schedule_id, service_date desc);

create index idx_maintenance_records_owner_id
  on public.maintenance_records (owner_id);

-- ============================================================================
-- 5. Row Level Security (RLS)
-- ============================================================================

alter table public.user_profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.odometer_readings enable row level security;
alter table public.maintenance_schedules enable row level security;
alter table public.maintenance_records enable row level security;

-- user_profiles policies
create policy "user_profiles_select_own"
  on public.user_profiles for select to authenticated
  using (user_id = auth.uid());

create policy "user_profiles_insert_own"
  on public.user_profiles for insert to authenticated
  with check (user_id = auth.uid());

create policy "user_profiles_update_own"
  on public.user_profiles for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "user_profiles_delete_own"
  on public.user_profiles for delete to authenticated
  using (user_id = auth.uid());

-- vehicles policies
create policy "vehicles_select_own"
  on public.vehicles for select to authenticated
  using (owner_id = auth.uid());

create policy "vehicles_insert_own"
  on public.vehicles for insert to authenticated
  with check (owner_id = auth.uid());

create policy "vehicles_update_own"
  on public.vehicles for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "vehicles_delete_own"
  on public.vehicles for delete to authenticated
  using (owner_id = auth.uid());

-- odometer_readings policies
create policy "odometer_readings_select_own"
  on public.odometer_readings for select to authenticated
  using (owner_id = auth.uid());

create policy "odometer_readings_insert_own"
  on public.odometer_readings for insert to authenticated
  with check (owner_id = auth.uid());

create policy "odometer_readings_update_own"
  on public.odometer_readings for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "odometer_readings_delete_own"
  on public.odometer_readings for delete to authenticated
  using (owner_id = auth.uid());

-- maintenance_schedules policies
create policy "maintenance_schedules_select_own"
  on public.maintenance_schedules for select to authenticated
  using (owner_id = auth.uid());

create policy "maintenance_schedules_insert_own"
  on public.maintenance_schedules for insert to authenticated
  with check (owner_id = auth.uid());

create policy "maintenance_schedules_update_own"
  on public.maintenance_schedules for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "maintenance_schedules_delete_own"
  on public.maintenance_schedules for delete to authenticated
  using (owner_id = auth.uid());

-- maintenance_records policies
create policy "maintenance_records_select_own"
  on public.maintenance_records for select to authenticated
  using (owner_id = auth.uid());

create policy "maintenance_records_insert_own"
  on public.maintenance_records for insert to authenticated
  with check (owner_id = auth.uid());

create policy "maintenance_records_update_own"
  on public.maintenance_records for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "maintenance_records_delete_own"
  on public.maintenance_records for delete to authenticated
  using (owner_id = auth.uid());
