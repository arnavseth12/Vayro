-- Blumi rewards: XP, streaks and invites that follow the account.
-- Paste this into Supabase > SQL Editor > New query > Run.
-- Safe to run more than once.
--
-- XP is a score. It is never spent and never goes down.
-- Quests pay once. Streak days pay every day. The streak resets after a gap.

create table if not exists public.rewards (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  code           text unique not null,
  xp             integer not null default 0,
  streak         integer not null default 0,
  longest_streak integer not null default 0,
  last_day       date,
  invites        integer not null default 0,
  referred_by    uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.reward_events (
  id         bigserial primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null,
  xp         integer not null default 0,
  note       text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists reward_events_user
  on public.reward_events (user_id, created_at desc);

create table if not exists public.reward_quests (
  user_id    uuid not null references auth.users (id) on delete cascade,
  quest      text not null,
  xp         integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, quest)
);

alter table public.rewards enable row level security;
alter table public.reward_events enable row level security;
alter table public.reward_quests enable row level security;

-- A signed-in user can read their own rows only. Writes go through the
-- functions below, so a browser cannot grant itself XP.
drop policy if exists "own rewards" on public.rewards;
create policy "own rewards"
  on public.rewards
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "own reward events" on public.reward_events;
create policy "own reward events"
  on public.reward_events
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "own reward quests" on public.reward_quests;
create policy "own reward quests"
  on public.reward_quests
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.rewards, public.reward_events, public.reward_quests to authenticated;
grant all on public.rewards, public.reward_events, public.reward_quests to service_role;

-- Internal: make the rewards row for the signed-in user if it is missing.
create or replace function public.rewards_ensure()
returns public.rewards
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.rewards;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  select * into v_row from public.rewards where user_id = v_uid;
  if found then
    return v_row;
  end if;

  insert into public.rewards (user_id, code)
  values (v_uid, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)))
  on conflict (user_id) do nothing;

  select * into v_row from public.rewards where user_id = v_uid;
  return v_row;
end;
$$;

-- The whole rewards page in one call: the row, today, quests and last events.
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

-- Daily check-in. One per day (America/New_York).
-- Streak days pay more each week:
--   week 1: 10 a day, week 2: 20, week 3: 30, week 4: 40, week 5 and on: 50.
-- 7 days in a row pays +100 once. 30 days in a row pays +1,000 once.
-- A missed day starts the streak again at 1. XP already earned stays.
create or replace function public.rewards_checkin()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.rewards;
  v_today date := (now() at time zone 'America/New_York')::date;
  v_streak integer;
  v_xp integer;
  v_bonus integer := 0;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  v_row := public.rewards_ensure();

  if v_row.last_day = v_today then
    return jsonb_build_object('already', true, 'xp', 0, 'streak', v_row.streak, 'bonus', 0);
  end if;

  if v_row.last_day = v_today - 1 then
    v_streak := v_row.streak + 1;
  else
    v_streak := 1;
  end if;

  v_xp := 10 * (1 + least((v_streak - 1) / 7, 4));

  update public.rewards
     set xp = xp + v_xp,
         streak = v_streak,
         longest_streak = greatest(longest_streak, v_streak),
         last_day = v_today,
         updated_at = now()
   where user_id = v_uid;

  insert into public.reward_events (user_id, kind, xp, note)
  values (v_uid, 'streak', v_xp, 'Day ' || v_streak || ' in a row');

  if v_streak = 7 then
    v_bonus := 100;
  elsif v_streak = 30 then
    v_bonus := 1000;
  end if;

  if v_bonus > 0 then
    update public.rewards
       set xp = xp + v_bonus, updated_at = now()
     where user_id = v_uid;

    insert into public.reward_events (user_id, kind, xp, note)
    values (v_uid, 'milestone', v_bonus, v_streak || ' days in a row');
  end if;

  return jsonb_build_object(
    'already', false,
    'xp', v_xp + v_bonus,
    'streak', v_streak,
    'bonus', v_bonus
  );
end;
$$;

-- One-time quests. Each pays once, even if the action happens again.
--   share   -> 500   (share a plan)
--   install -> 500   (open Blumi as an installed app)
create or replace function public.rewards_quest(p_quest text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_xp integer;
  v_name text;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  if p_quest = 'share' then
    v_xp := 500;
    v_name := 'Shared a plan';
  elsif p_quest = 'install' then
    v_xp := 500;
    v_name := 'Installed the app';
  else
    raise exception 'Unknown quest';
  end if;

  perform public.rewards_ensure();

  insert into public.reward_quests (user_id, quest, xp)
  values (v_uid, p_quest, v_xp)
  on conflict (user_id, quest) do nothing;

  if not found then
    return jsonb_build_object('already', true, 'xp', 0);
  end if;

  update public.rewards
     set xp = xp + v_xp, updated_at = now()
   where user_id = v_uid;

  insert into public.reward_events (user_id, kind, xp, note)
  values (v_uid, 'quest', v_xp, v_name);

  return jsonb_build_object('already', false, 'xp', v_xp);
end;
$$;

-- Add a friend's invite code. First code only. Both sides get 1,000 XP.
-- The friend who invited counts +1 invite. A user cannot use their own code.
create or replace function public.rewards_apply_referral(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(trim(coalesce(p_code, '')));
  v_ref public.rewards;
  v_me public.rewards;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if v_code = '' then
    raise exception 'Enter a code';
  end if;

  v_me := public.rewards_ensure();

  select * into v_ref from public.rewards where code = v_code;
  if not found then
    raise exception 'That code is not valid';
  end if;
  if v_ref.user_id = v_uid then
    raise exception 'That is your own code';
  end if;
  if v_me.referred_by is not null then
    raise exception 'You already used an invite code';
  end if;

  update public.rewards
     set referred_by = v_ref.user_id, xp = xp + 1000, updated_at = now()
   where user_id = v_uid;

  insert into public.reward_events (user_id, kind, xp, note)
  values (v_uid, 'invited', 1000, 'Joined with a friend''s code');

  update public.rewards
     set invites = invites + 1, xp = xp + 1000, updated_at = now()
   where user_id = v_ref.user_id;

  insert into public.reward_events (user_id, kind, xp, note)
  values (v_ref.user_id, 'invite', 1000, 'A friend joined');

  return jsonb_build_object('ok', true, 'xp', 1000);
end;
$$;

revoke all on function public.rewards_ensure() from public, anon;
revoke all on function public.rewards_me() from public, anon;
revoke all on function public.rewards_checkin() from public, anon;
revoke all on function public.rewards_quest(text) from public, anon;
revoke all on function public.rewards_apply_referral(text) from public, anon;

grant execute on function public.rewards_me() to authenticated;
grant execute on function public.rewards_checkin() to authenticated;
grant execute on function public.rewards_quest(text) to authenticated;
grant execute on function public.rewards_apply_referral(text) to authenticated;
