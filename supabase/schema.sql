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

-- ---------- v0.4: taste engine, preferences, bring-your-own AI ----------
-- Additive only: existing data is kept.

alter table items add column if not exists backdrop   text;
alter table items add column if not exists vote_count int;
alter table items add column if not exists popularity real;
alter table items add column if not exists language   text;             -- original language, ISO 639-1
alter table items add column if not exists keywords   text[] not null default '{}';
alter table items add column if not exists people     text[] not null default '{}';  -- d:director  a:actor  s:studio
alter table items add column if not exists runtime    int;               -- minutes (per episode for series)
alter table items add column if not exists meta_at    timestamptz;       -- when keywords/people were fetched

alter table library add column if not exists status     text check (status in ('watching','completed','dropped'));
alter table library add column if not exists rating     smallint check (rating between 1 and 5);
alter table library add column if not exists updated_at timestamptz not null default now();
create index if not exists library_item_idx on library(item_key);

alter table watchlist add column if not exists priority boolean not null default false;

create table if not exists user_prefs (
  user_id     uuid primary key references auth.users on delete cascade,
  languages   text[]   not null default '{}',     -- content languages you want more of
  services    text[]   not null default '{}',     -- streaming services you have
  region      text     not null default 'US',
  exploration smallint not null default 30 check (exploration between 0 and 100),
  ai_provider text     not null default 'auto',   -- auto | off | gemini | groq | openrouter | mistral | anthropic
  updated_at  timestamptz not null default now()
);

-- API keys people connect. key_enc is AES-256-GCM (see web/lib/secrets.js); only key_hint is ever shown.
create table if not exists ai_connections (
  user_id        uuid not null references auth.users on delete cascade,
  provider       text not null check (provider in ('gemini','groq','openrouter','mistral','anthropic')),
  model          text not null,
  key_enc        text not null,
  key_hint       text,
  status         text not null default 'ok',
  last_error     text,
  checked_at     timestamptz,
  cooldown_until timestamptz,
  created_at     timestamptz not null default now(),
  primary key (user_id, provider)
);

-- Picks we showed you: calibrates "match" against what you actually did, and rotates out titles you keep passing on.
create table if not exists rec_seen (
  user_id     uuid not null references auth.users on delete cascade,
  item_key    text not null,
  shown       int  not null default 1,
  first_shown timestamptz not null default now(),
  last_shown  timestamptz not null default now(),
  last_match  smallint,
  primary key (user_id, item_key)
);

-- Counts a pick as shown again only after 6 hours, so reloading the page doesn't.
create or replace function mark_seen(p_user uuid, p_keys text[], p_matches int[])
returns void language sql as $$
  insert into rec_seen as s (user_id, item_key, shown, first_shown, last_shown, last_match)
  select distinct on (k) p_user, k, 1, now(), now(), m::smallint
  from unnest(p_keys, p_matches) as u(k, m) where k is not null
  on conflict (user_id, item_key) do update set
    shown      = s.shown + case when now() - s.last_shown > interval '6 hours' then 1 else 0 end,
    last_shown = case when now() - s.last_shown > interval '6 hours' then now() else s.last_shown end,
    last_match = coalesce(excluded.last_match, s.last_match);
$$;

-- "Viewers who watch what you watch also watch…": aggregate counts only, never who.
-- A title is returned only when at least 3 other viewers share it (k-anonymity), whatever p_min_users says.
create or replace function co_watched(p_user uuid, p_seeds text[], p_min_users int default 3, p_limit int default 60)
returns table(item_key text, users int, score real) language sql stable as $$
  with peers as (
    select l.user_id, count(*)::real as overlap
    from library l
    where l.item_key = any(p_seeds) and l.user_id <> p_user and coalesce(l.status, '') <> 'dropped'
    group by l.user_id
  ), mine as (
    select m.item_key from library m where m.user_id = p_user
    union select f.item_key from feedback f where f.user_id = p_user and f.signal < 0
  )
  select l.item_key, count(distinct l.user_id)::int as users, sum(sqrt(p.overlap))::real as score
  from library l
  join peers p on p.user_id = l.user_id
  where l.item_key <> all(p_seeds)
    and coalesce(l.status, '') <> 'dropped'
    and not exists (select 1 from mine where mine.item_key = l.item_key)
  group by l.item_key
  having count(distinct l.user_id) >= greatest(coalesce(p_min_users, 3), 3)
  order by score desc
  limit least(greatest(coalesce(p_limit, 60), 1), 100);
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
alter table user_prefs       enable row level security;
alter table ai_connections   enable row level security;
alter table rec_seen         enable row level security;

revoke execute on function bump_library(uuid, text, int, text, timestamptz) from anon, authenticated, public;
revoke execute on function watch_insights(uuid, text, timestamptz) from anon, authenticated, public;
revoke execute on function mark_seen(uuid, text[], int[]) from anon, authenticated, public;
revoke execute on function co_watched(uuid, text[], int, int) from anon, authenticated, public;
