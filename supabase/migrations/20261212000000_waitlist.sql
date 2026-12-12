-- One row per email address from the landing page.
-- The page writes rows with the publishable key. Nobody can read the list
-- from a browser; use the Supabase dashboard or the service role.

create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  email text not null unique check (length(email) between 3 and 320),
  source text not null default 'direct' check (length(source) between 1 and 80),
  created_at timestamptz not null default now()
);

alter table public.waitlist enable row level security;

drop policy if exists "anyone can join the list" on public.waitlist;

create policy "anyone can join the list"
  on public.waitlist
  for insert
  to anon, authenticated
  with check (
    length(email) between 3 and 320
    and length(source) between 1 and 80
  );

grant insert on public.waitlist to anon, authenticated;
grant all on public.waitlist to service_role;
