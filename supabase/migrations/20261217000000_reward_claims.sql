-- Blumi reward catalog: things a level unlocks, claimed once each.
-- Paste this into Supabase > SQL Editor > New query > Run, after
-- 20261216000000_rewards.sql. Safe to run more than once.
--
-- XP stays a score: claiming never takes XP away. A reward unlocks when total
-- XP reaches its level, and each reward can be claimed once per account.
-- The catalog below must match REWARDS in js/rewards.js.
-- Claims are fulfilled by hand: read public.reward_claims where status = 'new'.

create table if not exists public.reward_claims (
  user_id    uuid not null references auth.users (id) on delete cascade,
  reward     text not null,
  status     text not null default 'new' check (status in ('new', 'sent')),
  created_at timestamptz not null default now(),
  primary key (user_id, reward)
);

alter table public.reward_claims enable row level security;

drop policy if exists "own reward claims" on public.reward_claims;
create policy "own reward claims"
  on public.reward_claims
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.reward_claims to authenticated;
grant all on public.reward_claims to service_role;

-- XP each reward needs. Keep in step with REWARDS in js/rewards.js.
create or replace function public.rewards_cost(p_reward text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_reward
    when 'wallpapers'  then 250
    when 'month'       then 750
    when 'stickers'    then 750
    when 'coffee'      then 2000
    when 'three-months' then 2000
    when 'year'        then 5000
  end;
$$;

-- Claim one unlocked reward. Errors if it is unknown or still locked.
create or replace function public.rewards_claim(p_reward text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_need integer := public.rewards_cost(p_reward);
  v_row public.rewards;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if v_need is null then
    raise exception 'Unknown reward';
  end if;

  v_row := public.rewards_ensure();
  if v_row.xp < v_need then
    raise exception 'Reward still locked';
  end if;

  insert into public.reward_claims (user_id, reward)
  values (v_uid, p_reward)
  on conflict (user_id, reward) do nothing;

  if not found then
    return jsonb_build_object('already', true);
  end if;

  insert into public.reward_events (user_id, kind, xp, note)
  values (v_uid, 'claim', 0, 'Claimed ' || p_reward);

  return jsonb_build_object('already', false);
end;
$$;

-- rewards_me again, now with the account's claims.
create or replace function public.rewards_me()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.rewards;
  v_today date := (now() at time zone 'America/New_York')::date;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  v_row := public.rewards_ensure();

  return jsonb_build_object(
    'row', to_jsonb(v_row),
    'today', v_today,
    'checkedIn', (v_row.last_day = v_today),
    'quests', coalesce(
      (select jsonb_agg(to_jsonb(q)) from public.reward_quests q where q.user_id = v_uid),
      '[]'::jsonb
    ),
    'claims', coalesce(
      (select jsonb_agg(c.reward) from public.reward_claims c where c.user_id = v_uid),
      '[]'::jsonb
    ),
    'events', coalesce(
      (select jsonb_agg(to_jsonb(e) order by e.created_at desc)
         from (select * from public.reward_events
                where user_id = v_uid
                order by created_at desc
                limit 15) e),
      '[]'::jsonb
    )
  );
end;
$$;

revoke execute on function public.rewards_claim(text) from public, anon;
revoke execute on function public.rewards_cost(text) from public, anon;
grant execute on function public.rewards_claim(text) to authenticated;
grant execute on function public.rewards_me() to authenticated;
