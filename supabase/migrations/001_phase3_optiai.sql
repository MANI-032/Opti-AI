-- ============================================================================
-- OptiAI Phase 3 — Supabase Postgres Schema, Explicit Grants & Strict RLS
-- Project: OptiAI (idempotent — safe to re-run in Supabase SQL Editor)
-- ============================================================================

-- Extensions
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Profiles table (linked to auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  age_bracket text check (age_bracket in ('under-40', '40-plus')),
  personal_offset_od_d numeric(4, 2) not null default 0.00
    check (personal_offset_od_d between -0.50 and 0.50),
  personal_offset_os_d numeric(4, 2) not null default 0.00
    check (personal_offset_os_d between -0.50 and 0.50),
  updated_at timestamptz not null default now()
);

-- Auto-create profile row when a new auth.users account signs up
create or replace function public.handle_new_optiai_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_optiai on auth.users;
create trigger on_auth_user_created_optiai
  after insert on auth.users
  for each row execute function public.handle_new_optiai_user();

-- ----------------------------------------------------------------------------
-- 2. Screening Sessions table (personal vision screening history)
-- ----------------------------------------------------------------------------
create table if not exists public.screening_sessions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  telemetry_mode text not null check (telemetry_mode in ('webcam', 'manual-fallback')),
  target_distance_cm integer not null,
  pixels_per_mm numeric(8, 4) not null,
  calibrated_dpr numeric(5, 2) not null default 1.00,
  reference_focal_locked boolean not null default false,
  model_version text not null default 'v1.0-baseline',
  reliability_score integer not null check (reliability_score between 0 and 100),
  -- Right Eye (OD) structured summary
  od_logmar numeric(5, 3),
  od_ci_low numeric(5, 3),
  od_ci_high numeric(5, 3),
  od_sph_d numeric(5, 2),
  od_cyl_note text,
  od_axis_deg integer,
  od_add_d numeric(4, 2),
  -- Left Eye (OS) structured summary
  os_logmar numeric(5, 3),
  os_ci_low numeric(5, 3),
  os_ci_high numeric(5, 3),
  os_sph_d numeric(5, 2),
  os_cyl_note text,
  os_axis_deg integer,
  os_add_d numeric(4, 2),
  -- Optional contrast sensitivity
  contrast_threshold_pct numeric(5, 2),
  contrast_log_cs numeric(4, 2),
  -- Full lossless client session payload for charts & replay
  session_payload jsonb not null
);

create index if not exists idx_screening_sessions_user_created
  on public.screening_sessions (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 3. Prescription Ground Truth table (opt-in real optometrist Rx pairs)
-- ----------------------------------------------------------------------------
create table if not exists public.prescription_ground_truth (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id text references public.screening_sessions(id) on delete set null,
  created_at timestamptz not null default now(),
  exam_date date,
  od_sph numeric(5, 2) not null check (od_sph between -10.00 and 6.00),
  od_cyl numeric(5, 2) check (od_cyl is null or od_cyl between -6.00 and 6.00),
  od_axis integer check (od_axis is null or od_axis between 0 and 180),
  os_sph numeric(5, 2) not null check (os_sph between -10.00 and 6.00),
  os_cyl numeric(5, 2) check (os_cyl is null or os_cyl between -6.00 and 6.00),
  os_axis integer check (os_axis is null or os_axis between 0 and 180),
  -- Optional snapshot of predicted values for fast flywheel analytics
  predicted_od_sph numeric(5, 2),
  predicted_os_sph numeric(5, 2),
  od_distance_logmar numeric(5, 3),
  os_distance_logmar numeric(5, 3),
  opt_in_anonymized_training boolean not null default true
);

create index if not exists idx_rx_ground_truth_user_created
  on public.prescription_ground_truth (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 4. Calibration Weights table (population defocus model parameters)
-- ----------------------------------------------------------------------------
create table if not exists public.calibration_weights (
  version text primary key,
  is_active boolean not null default false,
  blendowske_k numeric(6, 4) not null default 0.3800,
  bias_offset_d numeric(5, 3) not null default 0.000,
  sample_count integer not null default 0,
  mae_diopters numeric(5, 3),
  within_050d_pct numeric(5, 2),
  created_at timestamptz not null default now()
);

-- Seed default Blendowske baseline row idempotently
insert into public.calibration_weights (
  version,
  is_active,
  blendowske_k,
  bias_offset_d,
  sample_count,
  mae_diopters,
  within_050d_pct
)
values (
  'v1.0-baseline',
  true,
  0.3800,
  0.000,
  0,
  null,
  null
)
on conflict (version) do nothing;

-- ----------------------------------------------------------------------------
-- 5. Enable Row-Level Security (RLS) on every public table
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.screening_sessions enable row level security;
alter table public.prescription_ground_truth enable row level security;
alter table public.calibration_weights enable row level security;

-- profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = id);

-- screening_sessions policies
drop policy if exists "sessions_select_own" on public.screening_sessions;
create policy "sessions_select_own"
  on public.screening_sessions for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "sessions_insert_own" on public.screening_sessions;
create policy "sessions_insert_own"
  on public.screening_sessions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "sessions_update_own" on public.screening_sessions;
create policy "sessions_update_own"
  on public.screening_sessions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "sessions_delete_own" on public.screening_sessions;
create policy "sessions_delete_own"
  on public.screening_sessions for delete
  to authenticated
  using (auth.uid() = user_id);

-- prescription_ground_truth policies
drop policy if exists "rx_select_own" on public.prescription_ground_truth;
create policy "rx_select_own"
  on public.prescription_ground_truth for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "rx_insert_own" on public.prescription_ground_truth;
create policy "rx_insert_own"
  on public.prescription_ground_truth for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "rx_update_own" on public.prescription_ground_truth;
create policy "rx_update_own"
  on public.prescription_ground_truth for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "rx_delete_own" on public.prescription_ground_truth;
create policy "rx_delete_own"
  on public.prescription_ground_truth for delete
  to authenticated
  using (auth.uid() = user_id);

-- calibration_weights policies (read-only public access to active weights)
drop policy if exists "calibration_weights_read_active" on public.calibration_weights;
create policy "calibration_weights_read_active"
  on public.calibration_weights for select
  to anon, authenticated
  using (is_active = true);

-- ----------------------------------------------------------------------------
-- 6. Explicit Postgres GRANT statements (required in modern Supabase to avoid 42501)
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

-- Personal tables: authenticated users only (enforced by RLS above)
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.screening_sessions to authenticated;
grant select, insert, update, delete on table public.prescription_ground_truth to authenticated;

-- Active calibration weights: read-only for both guest (anon) and signed-in users
grant select on table public.calibration_weights to anon, authenticated;
