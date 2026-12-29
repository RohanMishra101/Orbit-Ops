-- Orbit Ops v3: score is no longer equal to kills (combo multiplier, enemy
-- values), and there is a daily run where every player gets the same waves.
-- Run this after 0001_leaderboard.sql.

alter table public.runs
  add column mode text not null default 'normal' check (mode in ('normal', 'daily'));

-- daily_date is the UTC day the run started on; null for normal runs.
alter table public.scores
  add column mode text not null default 'normal' check (mode in ('normal', 'daily')),
  add column daily_date date;

create index scores_daily_idx on public.scores (daily_date, score desc, duration_ms asc)
  where daily_date is not null;

-- Best score per player in today's daily run (UTC).
create view public.leaderboard_daily_run with (security_invoker = true) as
select rank() over (order by b.score desc, b.duration_ms asc)::int as rank,
       p.display_name, b.score, b.duration_ms, b.created_at, b.user_id
from (
  select distinct on (s.user_id) s.*
  from public.scores s
  where s.daily_date = (now() at time zone 'utc')::date
  order by s.user_id, s.score desc, s.duration_ms asc
) b
join public.profiles p on p.user_id = b.user_id and not p.banned;

grant select on public.leaderboard_daily_run to anon, authenticated;

-- Scores from before this version counted one point per kill and are not
-- comparable with the new scoring. To start the boards fresh, uncomment:
-- truncate public.scores, public.runs;
