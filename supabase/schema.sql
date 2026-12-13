-- KONTEYcaty schema. Run in Supabase → SQL Editor (safe to re-run: it only adds what is missing).
-- All access goes through the Next.js API (service role), so RLS is ON with no
-- policies: the public anon key can't read or write anything directly.

create table if not exists items (
  item_key   text primary key,                -- tmdb:movie:603 | tmdb:tv:1399 | mal:5114
  source     text not null check (source in ('tmdb','mal')),
  source_id  text not null,
  kind       text not null check (kind in ('movie','series','anime')),
  title      text not null,
  year       int,
  poster     text,
  genres     text[] not null default '{}',
  overview   text,
  rating     numeric,
  url        text,
  updated_at timestamptz not null default now()
);

create table if not exists extension_tokens (
  token_hash   text primary key,               -- sha256 of the token, never the token itself
  user_id      uuid not null references auth.users on delete cascade,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists extension_tokens_user_idx on extension_tokens(user_id);

create table if not exists watch_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users on delete cascade,
  platform   text not null,
  raw_title  text not null,
  subtitle   text,
  url        text,
  seconds    int  not null check (seconds > 0),
  item_key   text references items on delete set null,   -- null = couldn't match
  watched_at timestamptz not null default now()
);
create index if not exists watch_events_user_idx on watch_events(user_id, watched_at desc);

create table if not exists library (
  user_id       uuid not null references auth.users on delete cascade,
  item_key      text not null references items on delete cascade,
  total_seconds int  not null default 0,
  sessions      int  not null default 0,
  platforms     text[] not null default '{}',
  first_watched timestamptz not null default now(),
  last_watched  timestamptz not null default now(),
  primary key (user_id, item_key)
);

create table if not exists feedback (
  user_id    uuid not null references auth.users on delete cascade,
  item_key   text not null references items on delete cascade,
  signal     smallint not null check (signal in (-1, 1)),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_key)
);

create table if not exists title_cache (
  raw_key    text primary key,                 -- normalized title → match (null = no match)
  item_key   text references items on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists rec_cache (
  user_id    uuid primary key references auth.users on delete cascade,
  signature  text not null,
  payload    jsonb not null,
  created_at timestamptz not null default now()
);

-- Your own fixes for page titles: item_key = the right title, null = "ignore this title".
create table if not exists title_overrides (
  user_id    uuid not null references auth.users on delete cascade,
  platform   text not null,
  raw_title  text not null,
  item_key   text references items on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, platform, raw_title)
);

-- Saved for later
create table if not exists watchlist (
  user_id  uuid not null references auth.users on delete cascade,
  item_key text not null references items on delete cascade,
  added_at timestamptz not null default now(),
  primary key (user_id, item_key)
);

-- Atomic "add watch time" upsert. A gap of 30+ min counts as a new session.
create or replace function bump_library(
  p_user uuid, p_item text, p_seconds int, p_platform text, p_at timestamptz
) returns void language sql as $$
  insert into library as l (user_id, item_key, total_seconds, sessions, platforms, first_watched, last_watched)
  values (p_user, p_item, p_seconds, 1, array[p_platform], p_at, p_at)
  on conflict (user_id, item_key) do update set
    total_seconds = l.total_seconds + excluded.total_seconds,
    sessions      = l.sessions + case when excluded.last_watched - l.last_watched > interval '30 minutes' then 1 else 0 end,
    platforms     = case when p_platform = any(l.platforms) then l.platforms else l.platforms || p_platform end,
    last_watched  = greatest(l.last_watched, excluded.last_watched);
$$;

-- Watch time per day and per hour of day in the viewer's timezone (Insights view).
-- One jsonb value, so it isn't cut off by the API's row limit.
create or replace function watch_insights(p_user uuid, p_tz text, p_since timestamptz)
returns jsonb language sql stable as $$
  with ev as (
    select watched_at at time zone p_tz as t, seconds
    from watch_events where user_id = p_user and watched_at >= p_since
  )
  select jsonb_build_object(
    'days',  coalesce((select jsonb_agg(jsonb_build_array(to_char(d, 'YYYY-MM-DD'), s) order by d)
                       from (select t::date as d, sum(seconds) as s from ev group by 1) x), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_array(h, s) order by h)
                       from (select extract(hour from t)::int as h, sum(seconds) as s from ev group by 1) y), '[]'::jsonb)
  );
$$;

alter table items            enable row level security;
alter table extension_tokens enable row level security;
alter table watch_events     enable row level security;
alter table library          enable row level security;
alter table feedback         enable row level security;
alter table title_cache      enable row level security;
alter table rec_cache        enable row level security;
alter table title_overrides  enable row level security;
alter table watchlist        enable row level security;

revoke execute on function bump_library(uuid, text, int, text, timestamptz) from anon, authenticated, public;
revoke execute on function watch_insights(uuid, text, timestamptz) from anon, authenticated, public;
