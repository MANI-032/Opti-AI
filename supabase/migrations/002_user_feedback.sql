-- ============================================================================
-- OptiAI Phase 12 — Live User Feedback & NPS Collector
-- Idempotent migration — safe to re-run in Supabase SQL Editor.
-- Includes explicit 2026 Postgres GRANT statements + strict RLS.
-- ============================================================================

create extension if not exists "pgcrypto";

create table if not exists public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  rating integer not null check (rating between 1 and 5),
  category text not null default 'general'
    check (category in ('general', 'accuracy', 'ux', 'voice', 'bug', 'feature')),
  message text not null default '' check (char_length(message) <= 1000),
  route text not null default '/',
  lang text not null default 'en' check (lang in ('en', 'te', 'hi')),
  user_id uuid null references auth.users(id) on delete set null
);

create index if not exists idx_user_feedback_created_at
  on public.user_feedback (created_at desc);

alter table public.user_feedback enable row level security;

-- Explicit 2026 Postgres GRANTs (required alongside RLS)
grant insert on table public.user_feedback to anon, authenticated;
grant select on table public.user_feedback to authenticated;

drop policy if exists "Allow anon and authenticated feedback inserts"
  on public.user_feedback;
create policy "Allow anon and authenticated feedback inserts"
  on public.user_feedback
  for insert
  to anon, authenticated
  with check (
    rating between 1 and 5
    and char_length(message) <= 1000
    and (user_id is null or auth.uid() = user_id)
  );

drop policy if exists "Users can view their own submitted feedback"
  on public.user_feedback;
create policy "Users can view their own submitted feedback"
  on public.user_feedback
  for select
  to authenticated
  using (auth.uid() = user_id);
