-- Orbit Ops global leaderboard.
-- Players sign in anonymously. Browsers may read everything and edit their own
-- profile; runs and scores are written only by the Edge Functions (service role).

create table public.profiles (
  user_id      uuid primary key references auth.users on delete cascade,
  display_name text not null
    check (char_length(display_name) between 2 and 16 and display_name ~ '^[A-Za-z0-9 _-]+$'),
  banned       boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- One row per started run, issued by the server so run length can be checked.
create table public.runs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade,
  started_at     timestamptz not null default now(),
  submitted      boolean not null default false
);
create index runs_user_started_idx on public.runs (user_id, started_at desc);

create table public.scores (
  id          bigserial primary key,
  run_id      uuid unique not null references public.runs (id) on delete cascade,
  user_id     uuid not null references auth.users on delete cascade,
  score       int not null check (score >= 0),
  kills       int not null check (kills >= 0),
  duration_ms int not null check (duration_ms >= 0),
  created_at  timestamptz not null default now()
);
create index scores_rank_idx on public.scores (score desc, duration_ms asc);
create index scores_user_idx on public.scores (user_id, score desc, duration_ms asc);
create index scores_created_idx on public.scores (created_at desc);

-- ---------- Row Level Security ----------

alter table public.profiles enable row level security;
alter table public.runs enable row level security;
alter table public.scores enable row level security;

create policy "profiles are public" on public.profiles for select using (true);
create policy "insert own profile" on public.profiles for insert to authenticated
  with check (auth.uid() = user_id and banned = false);
create policy "update own profile" on public.profiles for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id and banned = false);

create policy "scores are public" on public.scores for select using (true);
-- No insert/update/delete policies on runs or scores: only the service role writes them.

-- Players cannot unban themselves: only the service role may change `banned`.
create function public.profiles_before_update() returns trigger
language plpgsql as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    new.banned := old.banned;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_before_update before update on public.profiles
  for each row execute function public.profiles_before_update();

-- ---------- Leaderboard views (best score per player, ranked) ----------
-- Tie-break: equal scores rank the faster run higher.

create view public.leaderboard_all_time with (security_invoker = true) as
select rank() over (order by b.score desc, b.duration_ms asc)::int as rank,
       p.display_name, b.score, b.duration_ms, b.created_at, b.user_id
from (
  select distinct on (s.user_id) s.*
  from public.scores s
  order by s.user_id, s.score desc, s.duration_ms asc
) b
join public.profiles p on p.user_id = b.user_id and not p.banned;

create view public.leaderboard_weekly with (security_invoker = true) as
select rank() over (order by b.score desc, b.duration_ms asc)::int as rank,
       p.display_name, b.score, b.duration_ms, b.created_at, b.user_id
from (
  select distinct on (s.user_id) s.*
  from public.scores s
  where s.created_at >= now() - interval '7 days'
  order by s.user_id, s.score desc, s.duration_ms asc
) b
join public.profiles p on p.user_id = b.user_id and not p.banned;

create view public.leaderboard_daily with (security_invoker = true) as
select rank() over (order by b.score desc, b.duration_ms asc)::int as rank,
       p.display_name, b.score, b.duration_ms, b.created_at, b.user_id
from (
  select distinct on (s.user_id) s.*
  from public.scores s
  where s.created_at >= now() - interval '1 day'
  order by s.user_id, s.score desc, s.duration_ms asc
) b
join public.profiles p on p.user_id = b.user_id and not p.banned;

grant select on public.leaderboard_all_time, public.leaderboard_weekly, public.leaderboard_daily to anon, authenticated;

-- Live updates: the leaderboard screen listens for new scores.
alter publication supabase_realtime add table public.scores;
