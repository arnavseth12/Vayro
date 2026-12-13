-- One row per user: to-dos added in Blumi and dismissed items, so they follow
-- the user across devices. Row Level Security: each user sees only their row.
-- Safe to run more than once.

create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 200000),
  updated_at timestamptz not null default now()
);

alter table public.user_state enable row level security;

drop policy if exists "own state" on public.user_state;

create policy "own state"
  on public.user_state
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.user_state to authenticated;
grant all on public.user_state to service_role;
