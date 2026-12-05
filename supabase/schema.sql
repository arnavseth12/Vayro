-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- One row per user holds their whole vayro workspace. Row Level Security means a signed-in user can only ever touch their own row.

create table if not exists public.vayro_workspaces (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null check (pg_column_size(data) < 5000000),
  rev        integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.vayro_workspaces enable row level security;

create policy "read own workspace"   on public.vayro_workspaces for select to authenticated using ((select auth.uid()) = user_id);
create policy "create own workspace" on public.vayro_workspaces for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own workspace" on public.vayro_workspaces for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own workspace" on public.vayro_workspaces for delete to authenticated using ((select auth.uid()) = user_id);

-- Lets a signed-in user delete their own account and (through the cascade) their saved workspace.
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
