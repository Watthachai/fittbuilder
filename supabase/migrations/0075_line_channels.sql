-- Real LINE for projects made from the chat module (รวมแชทลูกค้า, module ch).
-- Spec: docs/superpowers/specs/2026-12-16-omnichannel-line-design.md
--
-- A project connects one LINE Official Account in the studio. LINE sends the
-- OA's webhooks to /api/line/webhook/<channel id>; the demo reads them and
-- replies through /api/line/<channel id>/{events,send} with a key of its own.
--
-- Service role only: RLS on, no policies. The channel secret and the access
-- token never leave the server; of the demo key only the SHA-256 is kept.
-- Events are kept 30 days (the webhook route sweeps them).

create table if not exists fittbuilder_line_channels (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references fittbuilder_projects(id) on delete cascade,
  bot_user_id text not null check (length(bot_user_id) between 1 and 64),
  bot_basic_id text not null check (length(bot_basic_id) <= 64),
  bot_name text not null check (length(bot_name) <= 200),
  bot_picture text check (length(bot_picture) <= 1000),
  channel_secret text not null check (length(channel_secret) between 1 and 200),
  access_token text not null check (length(access_token) between 1 and 2000),
  key_hash text not null check (key_hash ~ '^[a-f0-9]{64}$'),
  connected_by uuid references auth.users(id) on delete set null,
  connected_at timestamptz not null default now()
);
alter table fittbuilder_line_channels enable row level security;

create table if not exists fittbuilder_line_events (
  id bigint generated always as identity primary key,
  channel_id uuid not null references fittbuilder_line_channels(id) on delete cascade,
  -- LINE's webhookEventId (redeliveries repeat it); null for a reply sent from the demo.
  event_id text check (length(event_id) <= 64),
  direction text not null check (direction in ('in', 'out')),
  kind text not null check (kind in ('message', 'follow', 'unfollow')),
  line_user_id text not null check (length(line_user_id) between 1 and 64),
  text text not null default '' check (length(text) <= 5000),
  -- Usable once, within a minute (LINE). reply_used_at is set by the send that takes it.
  reply_token text check (length(reply_token) <= 256),
  reply_used_at timestamptz,
  happened_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (channel_id, event_id)
);
alter table fittbuilder_line_events enable row level security;
create index if not exists fittbuilder_line_events_channel_idx on fittbuilder_line_events (channel_id, id);
create index if not exists fittbuilder_line_events_person_idx on fittbuilder_line_events (channel_id, line_user_id, id desc);
create index if not exists fittbuilder_line_events_age_idx on fittbuilder_line_events (channel_id, created_at);

-- The name and picture LINE gives for a person, looked up once when the demo first reads them.
create table if not exists fittbuilder_line_people (
  channel_id uuid not null references fittbuilder_line_channels(id) on delete cascade,
  line_user_id text not null check (length(line_user_id) between 1 and 64),
  display_name text not null check (length(display_name) <= 200),
  picture_url text check (length(picture_url) <= 1000),
  fetched_at timestamptz not null default now(),
  primary key (channel_id, line_user_id)
);
alter table fittbuilder_line_people enable row level security;
