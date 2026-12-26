-- Zordia's own database, from nothing.
--
-- Run this once, in the SQL editor of a Supabase project made for Zordia alone.
-- It creates the social schema, its tables, its functions, its row rules and
-- the private bucket that holds pictures and clips. It depends on nothing from
-- My Zord but Supabase's own auth.users, so accounts here are Zordia's accounts.
--
-- After it: Authentication -> Providers, turn on the ones you want (email is
-- already on), then Point both hosts at this project:
--   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY in .env.production
--
-- The parts below are the same migrations My Zord applied, in the order that
-- matters, so the two projects can be compared line by line.

-- ── from migrations/20261224070000_social.sql ───────────────────────────────────

-- My Zord social: profiles, follows, private chat, calls, posts, reels.
--
-- Rules the database itself enforces (the page only mirrors them):
--  * Nobody appears here until they join and choose a handle. E-mail addresses
--    are never exposed.
--  * A private account's posts are for accepted followers only.
--  * A chat is readable by its two members. Strangers get one request at most.
--  * A group is readable by its members, from the moment each one joined. Only
--    the owner adds people, and only their own friends.
--  * Stories last 24 hours.
--  * Calls ring only between friends (people who follow each other).
--  * Blocking hides both sides from each other and stops everything.
-- Safe to run more than once.

create schema if not exists social;
revoke all on schema social from public;
grant usage on schema social to authenticated, service_role;

-- ── tables ──────────────────────────────────────────────────────────────────
create table if not exists public.social_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  handle       text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  bio          text not null default '' check (char_length(bio) <= 160),
  avatar_url   text check (avatar_url is null or (char_length(avatar_url) <= 500 and avatar_url ~ '^https://(pamtctbuenukkoratfch\.supabase\.co/storage/v1/object/public/|lh3\.googleusercontent\.com/|s4\.anilist\.co/)')),
  is_private   boolean not null default true,
  followers    integer not null default 0,
  following    integer not null default 0,
  posts        integer not null default 0,
  created_at   timestamptz not null default now()
);
-- What only the owner may read.
create table if not exists public.social_settings (
  user_id     uuid primary key references public.social_profiles(user_id) on delete cascade,
  dm_from     text not null default 'everyone' check (dm_from in ('everyone', 'friends', 'none')),
  calls       boolean not null default true,
  show_online boolean not null default true,
  show_read   boolean not null default true,
  seen_at     timestamptz not null default now()
);
create table if not exists public.social_follows (
  follower_id uuid not null references public.social_profiles(user_id) on delete cascade,
  followee_id uuid not null references public.social_profiles(user_id) on delete cascade,
  status      text not null check (status in ('pending', 'accepted')),
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists social_follows_followee_idx on public.social_follows (followee_id, status);
create table if not exists public.social_blocks (
  blocker_id uuid not null references public.social_profiles(user_id) on delete cascade,
  blocked_id uuid not null references public.social_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists social_blocks_blocked_idx on public.social_blocks (blocked_id);

create table if not exists public.social_chats (
  id           uuid primary key default gen_random_uuid(),
  user_a       uuid references public.social_profiles(user_id) on delete cascade,
  user_b       uuid references public.social_profiles(user_id) on delete cascade,
  name         text check (char_length(name) between 1 and 60), -- only a group has a name
  owner_id     uuid references public.social_profiles(user_id) on delete set null,
  status       text not null default 'open' check (status in ('open', 'request')),
  requested_by uuid,
  ttl_hours    integer check (ttl_hours in (24, 168)),
  read_a       timestamptz,
  read_b       timestamptz,
  last_at      timestamptz,
  created_at   timestamptz not null default now(),
  unique (user_a, user_b),
  check (case when name is null then user_a is not null and user_b is not null and user_a < user_b else user_a is null and user_b is null end)
);
create index if not exists social_chats_b_idx on public.social_chats (user_b);
create index if not exists social_chats_owner_idx on public.social_chats (owner_id) where owner_id is not null;
create table if not exists public.social_members (
  chat_id   uuid not null references public.social_chats(id) on delete cascade,
  user_id   uuid not null references public.social_profiles(user_id) on delete cascade,
  read_at   timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);
create index if not exists social_members_user_idx on public.social_members (user_id);

create table if not exists public.social_messages (
  id         uuid primary key,
  chat_id    uuid not null references public.social_chats(id) on delete cascade,
  sender_id  uuid not null references public.social_profiles(user_id) on delete cascade,
  kind       text not null check (kind in ('text', 'image', 'video', 'audio', 'file', 'call', 'post', 'work')),
  body       text check (char_length(body) <= 4000),
  media      jsonb,
  reply_to   uuid references public.social_messages(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  deleted_at timestamptz
);
create index if not exists social_messages_chat_idx on public.social_messages (chat_id, created_at desc);
create index if not exists social_messages_sender_idx on public.social_messages (sender_id, created_at desc);
create index if not exists social_messages_reply_idx on public.social_messages (reply_to) where reply_to is not null;
create index if not exists social_messages_expiry_idx on public.social_messages (expires_at) where expires_at is not null;

create table if not exists public.social_calls (
  id          uuid primary key default gen_random_uuid(),
  chat_id     uuid not null references public.social_chats(id) on delete cascade,
  caller_id   uuid not null references public.social_profiles(user_id) on delete cascade,
  callee_id   uuid not null references public.social_profiles(user_id) on delete cascade,
  kind        text not null check (kind in ('audio', 'video')),
  status      text not null default 'ringing' check (status in ('ringing', 'active', 'ended', 'missed', 'declined')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  ended_at    timestamptz
);
create index if not exists social_calls_chat_idx on public.social_calls (chat_id);
create index if not exists social_calls_caller_idx on public.social_calls (caller_id, created_at desc);
create index if not exists social_calls_callee_idx on public.social_calls (callee_id, created_at desc);

create table if not exists public.social_posts (
  id         uuid primary key default gen_random_uuid(),
  author_id  uuid not null default auth.uid() references public.social_profiles(user_id) on delete cascade,
  kind       text not null check (kind in ('post', 'reel', 'story')),
  body       text not null default '' check (char_length(body) <= 2000),
  media      jsonb not null default '[]'::jsonb,
  work       jsonb, -- an anime, manga or film of My Zord
  likes      integer not null default 0,
  comments   integer not null default 0,
  views      integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists social_posts_kind_idx on public.social_posts (kind, created_at desc);
create index if not exists social_posts_author_idx on public.social_posts (author_id, created_at desc);
create table if not exists public.social_likes (
  post_id    uuid not null references public.social_posts(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.social_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists social_likes_user_idx on public.social_likes (user_id);
create table if not exists public.social_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.social_posts(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.social_profiles(user_id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists social_comments_post_idx on public.social_comments (post_id, created_at);
create index if not exists social_comments_user_idx on public.social_comments (user_id, created_at desc);
create table if not exists public.social_views (
  post_id    uuid not null references public.social_posts(id) on delete cascade,
  user_id    uuid not null references public.social_profiles(user_id) on delete cascade,
  watch_ms   bigint not null default 0,
  completed  boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists social_views_user_idx on public.social_views (user_id);

create table if not exists public.social_alerts (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.social_profiles(user_id) on delete cascade,
  actor_id   uuid not null references public.social_profiles(user_id) on delete cascade,
  type       text not null check (type in ('follow', 'request', 'accepted', 'like', 'comment')),
  post_id    uuid references public.social_posts(id) on delete cascade,
  body       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists social_alerts_user_idx on public.social_alerts (user_id, created_at desc);
create index if not exists social_alerts_actor_idx on public.social_alerts (actor_id);
create index if not exists social_alerts_post_idx on public.social_alerts (post_id);
-- Liking, unliking and liking again rings once.
create unique index if not exists social_alerts_once_idx on public.social_alerts
  (user_id, actor_id, type, coalesce(post_id, '00000000-0000-0000-0000-000000000000'::uuid)) where type <> 'comment';

create table if not exists public.social_push (
  endpoint   text primary key check (char_length(endpoint) <= 1000
    and endpoint ~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)/'),
  user_id    uuid not null references public.social_profiles(user_id) on delete cascade,
  p256dh     text not null check (char_length(p256dh) <= 200),
  auth       text not null check (char_length(auth) <= 100),
  lang       text not null default 'ar',
  created_at timestamptz not null default now()
);
create index if not exists social_push_user_idx on public.social_push (user_id);

create table if not exists public.social_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.social_profiles(user_id) on delete set null,
  target_id   uuid not null references public.social_profiles(user_id) on delete cascade,
  kind        text not null check (kind in ('user', 'post', 'comment', 'message')),
  item_id     uuid,
  reason      text not null check (char_length(reason) between 1 and 40),
  details     text check (char_length(details) <= 500),
  snapshot    jsonb,
  status      text not null default 'open' check (status in ('open', 'removed', 'dismissed')),
  decided_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists social_reports_status_idx on public.social_reports (status, created_at desc);
create index if not exists social_reports_target_idx on public.social_reports (target_id);
create index if not exists social_reports_reporter_idx on public.social_reports (reporter_id);

-- ── helpers (not reachable from the browser API) ────────────────────────────
-- A member who joined and is not suspended.
create or replace function social.member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_profiles s join public.profiles p on p.id = s.user_id
                  where s.user_id = (select auth.uid()) and not coalesce(p.suspended, false));
$$;
create or replace function social.blocked(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_blocks
                  where (blocker_id = x and blocked_id = y) or (blocker_id = y and blocked_id = x));
$$;
create or replace function social.follows(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_follows where follower_id = x and followee_id = y and status = 'accepted');
$$;
create or replace function social.friends(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select social.follows(x, y) and social.follows(y, x);
$$;
-- May the signed-in member see this account's posts and lists?
create or replace function social.can_view(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select social.member() and (target = (select auth.uid()) or (
    not social.blocked(target, (select auth.uid()))
    and (exists (select 1 from public.social_profiles s join public.profiles p on p.id = s.user_id
                  where s.user_id = target and not s.is_private and not coalesce(p.suspended, false))
         or social.follows((select auth.uid()), target))));
$$;
create or replace function social.can_view_post(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_posts where id = p and social.can_view(author_id)
                    and (kind <> 'story' or created_at > now() - interval '24 hours'));
$$;
create or replace function social.in_chat(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_chats where id = c and (select auth.uid()) in (user_a, user_b))
      or exists (select 1 from public.social_members where chat_id = c and user_id = (select auth.uid()));
$$;
-- A message of a group is for whoever was in it when it was sent.
create or replace function social.can_read(c uuid, at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_chats where id = c and (select auth.uid()) in (user_a, user_b))
      or exists (select 1 from public.social_members where chat_id = c and user_id = (select auth.uid()) and joined_at <= at);
$$;
create or replace function social.people_in(c uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select user_a from public.social_chats where id = c and user_a is not null
  union all select user_b from public.social_chats where id = c and user_b is not null
  union all select user_id from public.social_members where chat_id = c;
$$;
-- What may be said about a work: known fields, and covers from known places only,
-- so a card can never be used to load a stranger's address.
create or replace function social.clean_work(w jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if w is null then return null; end if;
  if coalesce(w->>'type', '') not in ('anime', 'manga', 'movie') or coalesce(w->>'id', '') !~ '^[0-9a-zA-Z-]{1,60}$'
     or char_length(btrim(coalesce(w->>'title', ''))) not between 1 and 200 then
    raise exception 'bad_media' using errcode = '22023';
  end if;
  return jsonb_strip_nulls(jsonb_build_object('type', w->>'type', 'id', w->>'id', 'title', btrim(w->>'title'),
    'source', case when w->>'source' in ('al', 'md') then w->>'source' end,
    'cover', case when char_length(w->>'cover') <= 400 and w->>'cover' ~ '^https://(s4\.anilist\.co|uploads\.mangadex\.org|cdn\.myanimelist\.net|image\.tmdb\.org)/' then w->>'cover' end));
end $$;
-- May the signed-in member write in this chat now?
create or replace function social.can_write(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select social.member() and exists (select 1 from public.social_chats
    where id = c and ((select auth.uid()) in (user_a, user_b) and not social.blocked(user_a, user_b)
       or exists (select 1 from public.social_members m where m.chat_id = c and m.user_id = (select auth.uid()))));
$$;
-- 100 MB each, and the whole free gigabyte is never filled.
create or replace function social.used_bytes(u uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum((metadata->>'size')::bigint), 0)::bigint from storage.objects
   where bucket_id = 'social-media' and (name like 'post/' || u || '/%' or name like 'chat/%/' || u || '/%');
$$;
create or replace function social.has_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select social.used_bytes((select auth.uid())) < 100 * 1024 * 1024
     and (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects) < 950::bigint * 1024 * 1024;
$$;
-- Files live at post/<author>/… and chat/<chat>/<sender>/…
create or replace function social.can_read_file(path text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare p text[] := string_to_array(path, '/');
begin
  if p[1] = 'post' then
    return social.can_view(p[2]::uuid)
      or (public.is_site_manager() and exists (select 1 from public.social_reports r
            where r.status = 'open' and r.kind = 'post' and r.snapshot->'media' @> jsonb_build_array(jsonb_build_object('path', path))));
  elsif p[1] = 'chat' then
    return social.in_chat(p[2]::uuid);
  end if;
  return false;
exception when invalid_text_representation then return false;
end $$;
create or replace function social.can_add_file(path text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare p text[] := string_to_array(path, '/'); me text := (select auth.uid())::text;
begin
  if not social.member() or not social.has_room() then return false; end if;
  if p[1] = 'post' then return p[2] = me and array_length(p, 1) = 3; end if;
  if p[1] = 'chat' then return p[3] = me and array_length(p, 1) = 4 and social.can_write(p[2]::uuid); end if;
  return false;
exception when invalid_text_representation then return false;
end $$;
create or replace function social.owns_file(path text) returns boolean
language sql stable set search_path = '' as $$
  select (path like 'post/%' and split_part(path, '/', 2) = (select auth.uid())::text)
      or (path like 'chat/%' and split_part(path, '/', 3) = (select auth.uid())::text);
$$;
-- Live topics: user:<id> is read-only and personal; chat:<id> carries typing,
-- presence and the call handshake between its two members.
create or replace function social.can_join_topic(topic text, writing boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if topic like 'user:%' then return not writing and topic = 'user:' || (select auth.uid()); end if;
  if topic like 'chat:%' then return social.can_write(substr(topic, 6)::uuid); end if;
  return false;
exception when invalid_text_representation then return false;
end $$;

-- Tell a member's open tabs at once. Never lets a live problem undo the write.
create or replace function social.tell(target uuid, event text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(payload, event, 'user:' || target, true);
exception when others then null;
end $$;
-- Reach the member's devices while the site is closed. Message text is not sent.
create or replace function social.push(target uuid, actor uuid, what text, path text, tag text, grp text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.social_push where user_id = target) then return; end if;
  perform net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/social',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := jsonb_build_object('action', 'push', 'user_id', target, 'what', what, 'path', path, 'tag', tag,
      'name', (select display_name from public.social_profiles where user_id = actor), 'group', grp),
    timeout_milliseconds := 10000);
exception when others then null;
end $$;

-- ── triggers ────────────────────────────────────────────────────────────────
create or replace function social.on_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
declare was boolean := tg_op <> 'INSERT' and old.status = 'accepted';
        now_ boolean := tg_op <> 'DELETE' and new.status = 'accepted';
        f uuid; t uuid;
begin
  if tg_op = 'DELETE' then f := old.follower_id; t := old.followee_id; else f := new.follower_id; t := new.followee_id; end if;
  if was <> now_ then
    update public.social_profiles set following = greatest(0, following + case when now_ then 1 else -1 end) where user_id = f;
    update public.social_profiles set followers = greatest(0, followers + case when now_ then 1 else -1 end) where user_id = t;
  end if;
  if tg_op = 'DELETE' then
    delete from public.social_alerts where user_id = t and actor_id = f and type = 'request';
    return old;
  end if;
  if tg_op = 'INSERT' then
    insert into public.social_alerts (user_id, actor_id, type)
    values (t, f, case when new.status = 'pending' then 'request' else 'follow' end) on conflict do nothing;
  elsif now_ and not was then
    delete from public.social_alerts where user_id = t and actor_id = f and type = 'request';
    insert into public.social_alerts (user_id, actor_id, type) values (f, t, 'accepted') on conflict do nothing;
  end if;
  return new;
end $$;
create or replace trigger social_follow_change after insert or update of status or delete on public.social_follows
  for each row execute function social.on_follow();

create or replace function social.on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.social_follows where (follower_id = new.blocker_id and followee_id = new.blocked_id)
                                       or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  delete from public.social_alerts where (user_id = new.blocker_id and actor_id = new.blocked_id)
                                      or (user_id = new.blocked_id and actor_id = new.blocker_id);
  return new;
end $$;
create or replace trigger social_block_added after insert on public.social_blocks for each row execute function social.on_block();

-- Opening the account accepts whoever was waiting.
create or replace function social.on_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.is_private and not new.is_private then
    update public.social_follows set status = 'accepted' where followee_id = new.user_id and status = 'pending';
  end if;
  return new;
end $$;
create or replace trigger social_profile_change after update of is_private on public.social_profiles
  for each row execute function social.on_profile();

create or replace function social.on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.social_chats; u uuid;
begin
  update public.social_chats set last_at = new.created_at,
         read_a = case when user_a = new.sender_id then new.created_at else read_a end,
         read_b = case when user_b = new.sender_id then new.created_at else read_b end
   where id = new.chat_id returning * into c;
  update public.social_members set read_at = new.created_at where chat_id = new.chat_id and user_id = new.sender_id;
  for u in select * from social.people_in(c.id) loop
    perform social.tell(u, 'message', to_jsonb(new));
    if u <> new.sender_id and new.kind <> 'call' then
      perform social.push(u, new.sender_id, case when c.status = 'request' then 'dm_request' else new.kind end,
                          '/social/chat/' || c.id, 'chat-' || c.id, c.name);
    end if;
  end loop;
  return new;
end $$;
create or replace trigger social_message_added after insert on public.social_messages for each row execute function social.on_message();

create or replace function social.on_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform social.tell(new.user_id, 'alert', jsonb_build_object('id', new.id, 'type', new.type));
  perform social.push(new.user_id, new.actor_id, new.type,
    case when new.post_id is null then '/social/alerts' else '/social/post/' || new.post_id end, 'alert-' || new.id);
  return new;
end $$;
create or replace trigger social_alert_added after insert on public.social_alerts for each row execute function social.on_alert();

create or replace function social.before_post() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb;
begin
  if jsonb_typeof(new.media) <> 'array' or jsonb_array_length(new.media) > 4 or length(new.media::text) > 4000 then
    raise exception 'bad_media' using errcode = '22023';
  end if;
  for m in select * from jsonb_array_elements(new.media) loop
    if coalesce(m->>'path', '') not like 'post/' || new.author_id || '/%'
       or (m ? 'poster' and m->>'poster' not like 'post/' || new.author_id || '/%') then
      raise exception 'bad_media' using errcode = '22023';
    end if;
  end loop;
  new.work := social.clean_work(new.work);
  if new.kind in ('reel', 'story') and jsonb_array_length(new.media) <> 1 then raise exception 'bad_media' using errcode = '22023'; end if;
  if btrim(new.body) = '' and jsonb_array_length(new.media) = 0 and new.work is null then raise exception 'empty' using errcode = '22023'; end if;
  if (select count(*) from public.social_posts where author_id = new.author_id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'too_fast' using errcode = '54000';
  end if;
  return new;
end $$;
create or replace trigger social_post_check before insert on public.social_posts for each row execute function social.before_post();

create or replace function social.count_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.kind, old.kind) = 'story' then
    -- A new story shows at once for the closest circle; the rest see it when they open the page.
    if tg_op = 'INSERT' then
      perform social.tell(f.follower_id, 'story', jsonb_build_object('from', new.author_id))
        from public.social_follows f where f.followee_id = new.author_id and f.status = 'accepted' order by social.friends(f.follower_id, new.author_id) desc limit 50;
    end if;
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' then update public.social_profiles set posts = posts + 1 where user_id = new.author_id; return new; end if;
  update public.social_profiles set posts = greatest(0, posts - 1) where user_id = old.author_id;
  return old;
end $$;
create or replace trigger social_post_count after insert or delete on public.social_posts for each row execute function social.count_post();

create or replace function social.on_like() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  if tg_op = 'DELETE' then
    update public.social_posts set likes = greatest(0, likes - 1) where id = old.post_id;
    return old;
  end if;
  update public.social_posts set likes = likes + 1 where id = new.post_id returning author_id into a;
  if a <> new.user_id then
    insert into public.social_alerts (user_id, actor_id, type, post_id) values (a, new.user_id, 'like', new.post_id) on conflict do nothing;
  end if;
  return new;
end $$;
create or replace trigger social_like_change after insert or delete on public.social_likes for each row execute function social.on_like();

create or replace function social.on_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  if tg_op = 'DELETE' then
    update public.social_posts set comments = greatest(0, comments - 1) where id = old.post_id;
    return old;
  end if;
  if (select count(*) from public.social_comments where user_id = new.user_id and created_at > now() - interval '1 minute') > 12 then
    raise exception 'too_fast' using errcode = '54000';
  end if;
  update public.social_posts set comments = comments + 1 where id = new.post_id returning author_id into a;
  if a <> new.user_id then
    insert into public.social_alerts (user_id, actor_id, type, post_id, body) values (a, new.user_id, 'comment', new.post_id, left(new.body, 120));
  end if;
  return new;
end $$;
create or replace trigger social_comment_change after insert or delete on public.social_comments for each row execute function social.on_comment();

-- ── actions the page calls ──────────────────────────────────────────────────
create or replace function public.social_join(p_handle text, p_name text, p_private boolean, p_avatar text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or exists (select 1 from public.profiles where id = me and coalesce(suspended, false)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.social_profiles (user_id, handle, display_name, is_private, avatar_url)
  values (me, lower(btrim(p_handle)), btrim(p_name), coalesce(p_private, true),
          case when length(p_avatar) <= 500 and p_avatar ~ '^https://(pamtctbuenukkoratfch\.supabase\.co/storage/v1/object/public/|lh3\.googleusercontent\.com/|s4\.anilist\.co/)' then p_avatar end);
  insert into public.social_settings (user_id) values (me);
end $$;

create or replace function public.social_search(p_q text) returns setof public.social_profiles
language sql stable security definer set search_path = '' as $$
  with q as (select lower(ltrim(btrim(coalesce(p_q, '')), '@')) as t)
  select s.* from public.social_profiles s, q
   where social.member() and char_length(q.t) >= 2 and s.user_id <> auth.uid()
     and (position(q.t in s.handle) > 0 or position(q.t in lower(s.display_name)) > 0)
     and not social.blocked(s.user_id, auth.uid())
     and not exists (select 1 from public.profiles p where p.id = s.user_id and coalesce(p.suspended, false))
   order by (s.handle = q.t) desc, (position(q.t in s.handle) = 1 or position(q.t in lower(s.display_name)) = 1) desc, s.followers desc, s.handle
   limit 25;
$$;

create or replace function public.social_follow(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); st text;
begin
  if not social.member() or p_user = me or social.blocked(me, p_user) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if (select count(*) from public.social_follows where follower_id = me and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too_fast' using errcode = '54000';
  end if;
  select case when is_private then 'pending' else 'accepted' end into st from public.social_profiles where user_id = p_user;
  if st is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  insert into public.social_follows (follower_id, followee_id, status) values (me, p_user, st) on conflict do nothing;
  return (select status from public.social_follows where follower_id = me and followee_id = p_user);
end $$;
create or replace function public.social_accept(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not social.member() then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.social_follows set status = 'accepted' where follower_id = p_user and followee_id = auth.uid() and status = 'pending';
end $$;

-- Where I stand with someone, for the buttons on their profile.
create or replace function public.social_relation(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not social.member() then null else jsonb_build_object(
    'i_follow', (select status from public.social_follows where follower_id = auth.uid() and followee_id = p_user),
    'follows_me', (select status from public.social_follows where follower_id = p_user and followee_id = auth.uid()),
    'i_blocked', exists (select 1 from public.social_blocks where blocker_id = auth.uid() and blocked_id = p_user),
    'can_view', social.can_view(p_user),
    'online', social.friends(auth.uid(), p_user) and exists (
       select 1 from public.social_settings where user_id = p_user and show_online and seen_at > now() - interval '2 minutes')
  ) end;
$$;

create or replace function public.social_open_chat(p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); a uuid := least(auth.uid(), p_user); b uuid := greatest(auth.uid(), p_user); c uuid; friend boolean; dm text;
begin
  if not social.member() or p_user = me then raise exception 'not_allowed' using errcode = '42501'; end if;
  select id into c from public.social_chats where user_a = a and user_b = b;
  if c is not null then return c; end if;
  if social.blocked(me, p_user) then raise exception 'not_allowed' using errcode = '42501'; end if;
  friend := social.friends(me, p_user);
  select dm_from into dm from public.social_settings where user_id = p_user;
  if dm is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if dm = 'none' or (dm = 'friends' and not friend) then raise exception 'dm_closed' using errcode = '42501'; end if;
  if not friend and (select count(*) from public.social_chats where requested_by = me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_fast' using errcode = '54000';
  end if;
  insert into public.social_chats (user_a, user_b, status, requested_by)
  values (a, b, case when friend then 'open' else 'request' end, case when friend then null else me end)
  on conflict (user_a, user_b) do nothing;
  return (select id from public.social_chats where user_a = a and user_b = b);
end $$;

create or replace function public.social_send(p_id uuid, p_chat uuid, p_kind text, p_body text default null, p_media jsonb default null, p_reply uuid default null)
returns public.social_messages
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c public.social_chats; m public.social_messages;
begin
  select * into m from public.social_messages where id = p_id;
  if found then -- a retry of a message that did arrive
    if m.sender_id = me then return m; end if;
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not social.can_write(p_chat) or p_kind = 'call' then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into c from public.social_chats where id = p_chat for update;
  if p_kind = 'text' and btrim(coalesce(p_body, '')) = '' then raise exception 'empty' using errcode = '22023'; end if;
  if p_kind in ('image', 'video', 'audio', 'file') then
    if coalesce(p_media->>'path', '') not like 'chat/' || p_chat || '/' || me || '/%'
       or (p_media ? 'poster' and p_media->>'poster' not like 'chat/' || p_chat || '/' || me || '/%')
       or length(p_media::text) > 2000 then
      raise exception 'bad_media' using errcode = '22023';
    end if;
  elsif p_kind = 'post' then
    if not social.can_view_post((p_media->>'post_id')::uuid) then raise exception 'not_allowed' using errcode = '42501'; end if;
    p_media := jsonb_build_object('post_id', p_media->>'post_id');
  elsif p_kind = 'work' then
    p_media := social.clean_work(p_media);
    if p_media is null then raise exception 'bad_media' using errcode = '22023'; end if;
  else
    p_media := null;
  end if;
  if c.status = 'request' then
    if social.friends(c.user_a, c.user_b) or c.requested_by <> me then -- answering accepts
      update public.social_chats set status = 'open', requested_by = null where id = p_chat;
    elsif p_kind <> 'text' or exists (select 1 from public.social_messages where chat_id = p_chat) then
      raise exception 'request_wait' using errcode = '42501';
    end if;
  end if;
  if (select count(*) from public.social_messages where sender_id = me and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'too_fast' using errcode = '54000';
  end if;
  if p_reply is not null and not exists (select 1 from public.social_messages where id = p_reply and chat_id = p_chat and social.can_read(chat_id, created_at)) then p_reply := null; end if;
  insert into public.social_messages (id, chat_id, sender_id, kind, body, media, reply_to, created_at, expires_at)
  values (p_id, p_chat, me, p_kind, nullif(p_body, ''), p_media, p_reply, clock_timestamp(),
          case when c.ttl_hours is not null then now() + make_interval(hours => c.ttl_hours) end)
  returning * into m;
  return m;
end $$;

create or replace function public.social_unsend(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.social_messages; u uuid;
begin
  update public.social_messages set body = null, media = null, reply_to = null, deleted_at = now()
   where id = p_id and sender_id = auth.uid() and kind <> 'call' and deleted_at is null returning * into m;
  if not found then return; end if;
  for u in select * from social.people_in(m.chat_id) loop
    perform social.tell(u, 'unsent', jsonb_build_object('id', m.id, 'chat_id', m.chat_id));
  end loop;
end $$;

create or replace function public.social_read(p_chat uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c public.social_chats;
begin
  update public.social_members set read_at = clock_timestamp() where chat_id = p_chat and user_id = me;
  if found then perform social.tell(me, 'read_self', jsonb_build_object('chat_id', p_chat)); return; end if;
  update public.social_chats set read_a = case when user_a = me then clock_timestamp() else read_a end,
                                 read_b = case when user_b = me then clock_timestamp() else read_b end
   where id = p_chat and me in (user_a, user_b) returning * into c;
  if not found or c.status = 'request' then return; end if;
  if (select show_read from public.social_settings where user_id = me) then
    perform social.tell(case when c.user_a = me then c.user_b else c.user_a end, 'read', jsonb_build_object('chat_id', c.id, 'at', clock_timestamp()));
  end if;
  perform social.tell(me, 'read_self', jsonb_build_object('chat_id', c.id));
end $$;

create or replace function public.social_chat_set(p_chat uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c public.social_chats; u uuid; everyone uuid[];
begin
  select * into c from public.social_chats where id = p_chat;
  if not found or not social.member() or not social.in_chat(p_chat) then raise exception 'not_allowed' using errcode = '42501'; end if;
  everyone := array(select * from social.people_in(p_chat));
  if p_action = 'accept' and c.requested_by <> me then
    update public.social_chats set status = 'open', requested_by = null where id = p_chat;
  elsif p_action = 'delete' and (c.name is null or c.owner_id = me) then
    delete from public.social_chats where id = p_chat;
  elsif p_action = 'leave' and c.name is not null then
    delete from public.social_members where chat_id = p_chat and user_id = me;
    if c.owner_id = me then
      update public.social_chats set owner_id = (select user_id from public.social_members where chat_id = p_chat order by joined_at limit 1) where id = p_chat;
    end if;
    delete from public.social_chats where id = p_chat and not exists (select 1 from public.social_members where chat_id = p_chat);
  elsif p_action in ('ttl_0', 'ttl_24', 'ttl_168') and c.status = 'open' and (c.name is null or c.owner_id = me) then
    update public.social_chats set ttl_hours = nullif(substr(p_action, 5)::int, 0) where id = p_chat;
  else
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  foreach u in array everyone loop
    perform social.tell(u, 'chat', jsonb_build_object('chat_id', c.id, 'action', case when p_action = 'leave' and u <> me then 'members' else p_action end));
  end loop;
end $$;

-- Groups. The owner picks from friends, so nobody lands in a stranger's group.
create or replace function public.social_group_create(p_name text, p_users uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c uuid; u uuid;
begin
  if not social.member() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if (select count(*) from public.social_chats where owner_id = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_fast' using errcode = '54000';
  end if;
  insert into public.social_chats (name, owner_id) values (btrim(p_name), me) returning id into c;
  insert into public.social_members (chat_id, user_id) values (c, me);
  foreach u in array coalesce(p_users, '{}') loop perform public.social_group_set(c, 'add', u); end loop;
  return c;
end $$;
create or replace function public.social_group_set(p_chat uuid, p_action text, p_user uuid default null, p_name text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); u uuid; everyone uuid[];
begin
  if not social.member() or not exists (select 1 from public.social_chats where id = p_chat and owner_id = me and name is not null for update) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  everyone := array(select * from social.people_in(p_chat));
  if p_action = 'add' then
    if not social.friends(me, p_user) then raise exception 'not_allowed' using errcode = '42501'; end if;
    if cardinality(everyone) >= 50 then raise exception 'group_full' using errcode = '54000'; end if;
    insert into public.social_members (chat_id, user_id) values (p_chat, p_user) on conflict do nothing;
    if found then
      everyone := everyone || p_user;
      perform social.push(p_user, me, 'group', '/social/chat/' || p_chat, 'chat-' || p_chat, (select name from public.social_chats where id = p_chat));
    end if;
  elsif p_action = 'remove' and p_user <> me then
    delete from public.social_members where chat_id = p_chat and user_id = p_user;
  elsif p_action = 'rename' then
    update public.social_chats set name = btrim(p_name) where id = p_chat;
  else
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  foreach u in array everyone loop
    perform social.tell(u, 'chat', jsonb_build_object('chat_id', p_chat, 'action', case when p_action = 'remove' and u = p_user then 'leave' else 'members' end));
  end loop;
end $$;
create or replace function public.social_group_members(p_chat uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', p.user_id, 'handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
           'owner', p.user_id = c.owner_id) order by (p.user_id = c.owner_id) desc, m.joined_at), '[]'::jsonb)
    from public.social_members m join public.social_profiles p on p.user_id = m.user_id join public.social_chats c on c.id = m.chat_id
   where m.chat_id = p_chat and social.member() and social.in_chat(p_chat);
$$;

create or replace function public.social_chat_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.at desc), '[]'::jsonb) from (
    select coalesce(c.last_at, c.created_at) as at, jsonb_build_object(
      'id', c.id, 'status', c.status, 'mine', case when c.name is null then c.requested_by else c.owner_id end = auth.uid(), 'ttl_hours', c.ttl_hours, 'last_at', c.last_at,
      'group', c.name is not null,
      'other', case when c.name is null then jsonb_build_object('user_id', p.user_id, 'handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url)
                    else jsonb_build_object('display_name', c.name, 'members', (select count(*) from public.social_members where chat_id = c.id)) end,
      'friend', c.name is null and social.friends(c.user_a, c.user_b),
      'blocked', c.name is null and social.blocked(c.user_a, c.user_b),
      'online', coalesce(s.show_online and s.seen_at > now() - interval '2 minutes' and social.friends(c.user_a, c.user_b), false),
      'other_read', case when s.show_read and c.status = 'open' then case when c.user_a = auth.uid() then c.read_b else c.read_a end end,
      'unread', (select count(*) from public.social_messages m where m.chat_id = c.id and m.sender_id <> auth.uid() and m.deleted_at is null
                   and (m.expires_at is null or m.expires_at > now())
                   and m.created_at > coalesce(g.read_at, case when c.user_a = auth.uid() then c.read_a else c.read_b end, '-infinity')),
      'last', (select jsonb_build_object('kind', m.kind, 'body', left(m.body, 120), 'sender_id', m.sender_id, 'deleted', m.deleted_at is not null, 'media', case m.kind when 'call' then m.media when 'work' then jsonb_build_object('title', m.media->>'title') end,
                        'from', case when c.name is not null then (select display_name from public.social_profiles where user_id = m.sender_id) end)
                 from public.social_messages m where m.chat_id = c.id and (m.expires_at is null or m.expires_at > now()) and (g.joined_at is null or m.created_at >= g.joined_at)
                order by m.created_at desc limit 1)) as j
      from public.social_chats c
      left join public.social_members g on g.chat_id = c.id and g.user_id = auth.uid()
      left join public.social_profiles p on p.user_id = case when c.user_a = auth.uid() then c.user_b else c.user_a end
      left join public.social_settings s on s.user_id = p.user_id
     where social.member() and (auth.uid() in (c.user_a, c.user_b) or g.user_id is not null)
       and (c.last_at is not null or c.requested_by is null or c.requested_by = auth.uid())
     order by at desc limit 200) x;
$$;

-- Calls. The voices and pictures never pass through here: this only rings.
create or replace function public.social_call_start(p_chat uuid, p_kind text) returns public.social_calls
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c public.social_chats; other uuid; k public.social_calls;
begin
  if not social.can_write(p_chat) then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into c from public.social_chats where id = p_chat;
  other := case when c.user_a = me then c.user_b else c.user_a end;
  if not social.friends(me, other) or not (select calls from public.social_settings where user_id = other) then
    raise exception 'calls_closed' using errcode = '42501';
  end if;
  if (select count(*) from public.social_calls where caller_id = me and created_at > now() - interval '10 minutes') >= 15 then
    raise exception 'too_fast' using errcode = '54000';
  end if;
  update public.social_calls set status = case status when 'ringing' then 'missed' else 'ended' end, ended_at = now()
   where status in ('ringing', 'active') and (caller_id = me or callee_id = me
      or (status = 'ringing' and created_at < now() - interval '1 minute') or created_at < now() - interval '12 hours');
  if exists (select 1 from public.social_calls where status in ('ringing', 'active') and other in (caller_id, callee_id)) then
    raise exception 'busy' using errcode = '42501';
  end if;
  insert into public.social_calls (chat_id, caller_id, callee_id, kind) values (p_chat, me, other, p_kind) returning * into k;
  perform social.tell(other, 'call', to_jsonb(k) || (select jsonb_build_object('from', jsonb_build_object(
    'user_id', user_id, 'handle', handle, 'display_name', display_name, 'avatar_url', avatar_url)) from public.social_profiles where user_id = me));
  perform social.push(other, me, 'call_' || p_kind, '/social/chat/' || p_chat || '?call=' || k.id, 'call-' || k.id);
  return k;
end $$;

-- p_device tells a member's other tabs which one picked up.
create or replace function public.social_call_set(p_call uuid, p_action text, p_device text default null) returns public.social_calls
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); k public.social_calls;
begin
  select * into k from public.social_calls where id = p_call and me in (caller_id, callee_id) for update;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_action = 'accept' then
    if k.status <> 'ringing' or me <> k.callee_id or k.created_at < now() - interval '1 minute' then raise exception 'call_over' using errcode = '42501'; end if;
    update public.social_calls set status = 'active', answered_at = now() where id = p_call returning * into k;
  elsif p_action = 'end' then
    if k.status not in ('ringing', 'active') then return k; end if;
    update public.social_calls set ended_at = now(),
           status = case when k.status = 'active' then 'ended' when me = k.callee_id then 'declined' else 'missed' end
     where id = p_call returning * into k;
    insert into public.social_messages (id, chat_id, sender_id, kind, media, created_at)
    values (gen_random_uuid(), k.chat_id, k.caller_id, 'call', jsonb_build_object('kind', k.kind, 'status', k.status,
      'secs', coalesce(extract(epoch from k.ended_at - k.answered_at)::int, 0)), clock_timestamp());
    if k.status = 'missed' then
      perform social.push(k.callee_id, k.caller_id, 'missed_call', '/social/chat/' || k.chat_id, 'call-' || k.id);
    end if;
  else
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform social.tell(k.caller_id, 'call_state', to_jsonb(k) || jsonb_build_object('device', p_device));
  perform social.tell(k.callee_id, 'call_state', to_jsonb(k) || jsonb_build_object('device', p_device));
  return k;
end $$;
-- Opening the site from a call notification.
create or replace function public.social_call_ringing() returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(k) || jsonb_build_object('from', jsonb_build_object('user_id', p.user_id, 'handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url))
    from public.social_calls k join public.social_profiles p on p.user_id = k.caller_id
   where k.callee_id = auth.uid() and k.status = 'ringing' and k.created_at > now() - interval '45 seconds'
   order by k.created_at desc limit 1;
$$;

-- One page of posts or reels. p_scope: home (mine and who I follow), explore
-- (every account I may see), or an account's id.
create or replace function public.social_feed(p_kind text, p_scope text, p_before timestamptz default null, p_limit integer default 12, p_post uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select t.created_at, to_jsonb(t) || jsonb_build_object(
      'seen', exists (select 1 from public.social_views v where v.post_id = t.id and v.user_id = auth.uid()),
      'liked', exists (select 1 from public.social_likes l where l.post_id = t.id and l.user_id = auth.uid()),
      'author', jsonb_build_object('user_id', a.user_id, 'handle', a.handle, 'display_name', a.display_name, 'avatar_url', a.avatar_url,
        'i_follow', (select f.status from public.social_follows f where f.follower_id = auth.uid() and f.followee_id = a.user_id))) as j
      from public.social_posts t join public.social_profiles a on a.user_id = t.author_id
     where social.member()
       and (p_post is null or t.id = p_post)
       and case when p_kind is null then t.kind <> 'story' or p_post is not null else t.kind = p_kind end
       and (t.kind <> 'story' or t.created_at > now() - interval '24 hours')
       and (p_before is null or t.created_at < p_before)
       and case p_scope when 'explore' then true
             when 'home' then t.author_id = auth.uid() or social.follows(auth.uid(), t.author_id)
             else t.author_id::text = p_scope end
       and social.can_view(t.author_id)
     order by t.created_at desc limit least(greatest(coalesce(p_limit, 12), 1), 30)) x;
$$;

create or replace function public.social_watch(p_post uuid, p_ms integer, p_done boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare fresh boolean;
begin
  if not social.can_view_post(p_post) or exists (select 1 from public.social_posts where id = p_post and author_id = auth.uid()) then return; end if;
  -- No more watch time than has really passed since the last report.
  insert into public.social_views as v (post_id, user_id, watch_ms, completed)
  values (p_post, auth.uid(), least(greatest(coalesce(p_ms, 0), 0), 120000), coalesce(p_done, false))
  on conflict (post_id, user_id) do update
    set watch_ms = v.watch_ms + least(excluded.watch_ms, (extract(epoch from now() - v.updated_at) * 1000)::bigint + 1000),
        completed = v.completed or excluded.completed, updated_at = now()
  returning (xmax = 0) into fresh;
  if fresh then update public.social_posts set views = views + 1 where id = p_post; end if;
end $$;
create or replace function public.social_post_stats(p_post uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('views', t.views, 'likes', t.likes, 'comments', t.comments,
    'watch_ms', coalesce(sum(v.watch_ms), 0), 'avg_ms', coalesce(avg(v.watch_ms), 0)::bigint,
    'completed', count(*) filter (where v.completed))
    from public.social_posts t left join public.social_views v on v.post_id = t.id
   where t.id = p_post and t.author_id = auth.uid() group by t.id;
$$;

create or replace function public.social_story_viewers(p_post uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', p.user_id, 'handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url) order by v.updated_at desc), '[]'::jsonb)
    from public.social_views v join public.social_profiles p on p.user_id = v.user_id
   where v.post_id = p_post and exists (select 1 from public.social_posts where id = p_post and author_id = auth.uid());
$$;

create or replace function public.social_badge() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not social.member() then return null; end if;
  update public.social_settings set seen_at = now() where user_id = me;
  return jsonb_build_object(
    'chats', (select count(*) from public.social_chats c where me in (c.user_a, c.user_b) and exists (
       select 1 from public.social_messages m where m.chat_id = c.id and m.sender_id <> me and m.deleted_at is null
         and m.created_at > coalesce(case when c.user_a = me then c.read_a else c.read_b end, '-infinity')))
      + (select count(*) from public.social_members g where g.user_id = me and exists (
       select 1 from public.social_messages m where m.chat_id = g.chat_id and m.sender_id <> me and m.deleted_at is null and m.created_at > g.read_at)),
    'alerts', (select count(*) from public.social_alerts where user_id = me and read_at is null));
end $$;

create or replace function public.social_report(p_kind text, p_target uuid, p_item uuid, p_reason text, p_details text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); snap jsonb; who uuid := p_target;
begin
  if not social.member() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if (select count(*) from public.social_reports where reporter_id = me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_fast' using errcode = '54000';
  end if;
  if p_kind = 'post' then
    select author_id, jsonb_build_object('body', body, 'media', media, 'kind', kind) into who, snap from public.social_posts where id = p_item and social.can_view_post(id);
  elsif p_kind = 'comment' then
    select user_id, jsonb_build_object('body', body, 'post_id', post_id) into who, snap from public.social_comments where id = p_item and social.can_view_post(post_id);
  elsif p_kind = 'message' then -- the one message the reporter chose to show
    select sender_id, jsonb_build_object('body', body, 'kind', kind) into who, snap from public.social_messages where id = p_item and sender_id <> me and social.can_read(chat_id, created_at);
  end if;
  if who is null or who = me then raise exception 'not_found' using errcode = 'P0002'; end if;
  insert into public.social_reports (reporter_id, target_id, kind, item_id, reason, details, snapshot)
  values (me, who, p_kind, p_item, p_reason, nullif(btrim(p_details), ''), snap);
end $$;
create or replace function public.social_reports_open() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('target', jsonb_build_object('handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url)) order by r.created_at), '[]'::jsonb)
    from public.social_reports r join public.social_profiles p on p.user_id = r.target_id
   where r.status = 'open' and public.is_site_manager();
$$;
create or replace function public.social_moderate(p_report uuid, p_remove boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.social_reports;
begin
  if not public.is_site_manager() then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into r from public.social_reports where id = p_report and status = 'open' for update;
  if not found then return; end if;
  if p_remove then
    if r.kind = 'post' then delete from public.social_posts where id = r.item_id;
    elsif r.kind = 'comment' then delete from public.social_comments where id = r.item_id;
    elsif r.kind = 'message' then update public.social_messages set body = null, media = null, deleted_at = now() where id = r.item_id;
    else raise exception 'not_allowed' using errcode = '42501'; end if;
  end if;
  update public.social_reports set status = case when p_remove then 'removed' else 'dismissed' end, decided_by = auth.uid()
   where id = r.id or (p_remove and item_id = r.item_id and status = 'open');
end $$;

-- Files of mine that nothing points to any more (expired, unsent, abandoned).
create or replace function public.social_storage() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('used', social.used_bytes(auth.uid()), 'limit', 100 * 1024 * 1024,
    'stale', coalesce((select jsonb_agg(o.name) from (
      select f.name from storage.objects f
       where f.bucket_id = 'social-media' and f.created_at < now() - interval '1 hour'
         and (f.name like 'post/' || auth.uid() || '/%' or f.name like 'chat/%/' || auth.uid() || '/%')
         and not exists (select 1 from public.social_posts t, jsonb_array_elements(t.media) m
                          where t.author_id = auth.uid() and f.name in (m->>'path', m->>'poster'))
         and not exists (select 1 from public.social_messages t where t.sender_id = auth.uid() and t.media is not null
                            and (t.expires_at is null or t.expires_at > now()) and f.name in (t.media->>'path', t.media->>'poster'))
       limit 100) o), '[]'::jsonb));
$$;
create or replace function public.social_leave() returns void
language sql security definer set search_path = '' as $$ delete from public.social_profiles where user_id = auth.uid(); $$;

create or replace function public.social_push_save(p_endpoint text, p_p256dh text, p_auth text, p_lang text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not social.member() then raise exception 'not_allowed' using errcode = '42501'; end if;
  -- A shared device belongs to whoever signed in last.
  insert into public.social_push (endpoint, user_id, p256dh, auth, lang) values (p_endpoint, auth.uid(), p_p256dh, p_auth, case when p_lang = 'en' then 'en' else 'ar' end)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang;
  delete from public.social_push where user_id = auth.uid() and endpoint not in (
    select endpoint from public.social_push where user_id = auth.uid() order by created_at desc limit 8);
end $$;

-- ── who may read and write what ─────────────────────────────────────────────
do $$ declare t text; begin
  foreach t in array array['profiles','settings','follows','blocks','chats','members','messages','calls','posts','likes','comments','views','alerts','push','reports'] loop
    execute format('alter table public.social_%s enable row level security', t);
    execute format('revoke all on public.social_%s from anon, authenticated', t);
  end loop;
end $$;
grant select on public.social_profiles, public.social_settings, public.social_follows, public.social_blocks,
  public.social_messages, public.social_posts, public.social_comments, public.social_alerts to authenticated;
grant update (display_name, bio, avatar_url, is_private) on public.social_profiles to authenticated;
grant update (dm_from, calls, show_online, show_read) on public.social_settings to authenticated;
grant delete on public.social_follows, public.social_blocks, public.social_posts, public.social_comments, public.social_likes, public.social_alerts, public.social_push to authenticated;
grant insert (blocker_id, blocked_id) on public.social_blocks to authenticated;
grant insert (id, kind, body, media, work) on public.social_posts to authenticated;
grant insert (post_id) on public.social_likes to authenticated;
grant select on public.social_likes to authenticated;
grant insert (post_id, body) on public.social_comments to authenticated;
grant update (read_at) on public.social_alerts to authenticated;
grant select (endpoint, user_id) on public.social_push to authenticated;

do $$ declare p record; begin
  for p in select policyname, schemaname, tablename from pg_policies
            where policyname like 'social\_%' and (tablename like 'social\_%' or (schemaname, tablename) in (('storage','objects'), ('realtime','messages'))) loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;
create policy social_profiles_read on public.social_profiles for select to authenticated
  using (user_id = (select auth.uid()) or ((select social.member()) and not social.blocked(user_id, (select auth.uid())))
         or exists (select 1 from public.social_blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = user_id));
create policy social_profiles_edit on public.social_profiles for update to authenticated
  using (user_id = (select auth.uid()) and (select social.member())) with check (user_id = (select auth.uid()));
create policy social_settings_read on public.social_settings for select to authenticated using (user_id = (select auth.uid()));
create policy social_settings_edit on public.social_settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_follows_read on public.social_follows for select to authenticated
  using ((select auth.uid()) in (follower_id, followee_id)
         or (status = 'accepted' and (social.can_view(followee_id) or social.can_view(follower_id))));
create policy social_follows_drop on public.social_follows for delete to authenticated using ((select auth.uid()) in (follower_id, followee_id));
create policy social_blocks_read on public.social_blocks for select to authenticated using (blocker_id = (select auth.uid()));
create policy social_blocks_add on public.social_blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy social_blocks_drop on public.social_blocks for delete to authenticated using (blocker_id = (select auth.uid()));
create policy social_messages_read on public.social_messages for select to authenticated
  using (social.can_read(chat_id, created_at) and (expires_at is null or expires_at > now()));
create policy social_posts_read on public.social_posts for select to authenticated
  using (social.can_view(author_id) and (kind <> 'story' or created_at > now() - interval '24 hours' or author_id = (select auth.uid())));
create policy social_posts_add on public.social_posts for insert to authenticated with check (author_id = (select auth.uid()) and (select social.member()));
create policy social_posts_drop on public.social_posts for delete to authenticated using (author_id = (select auth.uid()));
create policy social_likes_read on public.social_likes for select to authenticated using (user_id = (select auth.uid()));
create policy social_likes_add on public.social_likes for insert to authenticated with check (user_id = (select auth.uid()) and social.can_view_post(post_id));
create policy social_likes_drop on public.social_likes for delete to authenticated using (user_id = (select auth.uid()));
create policy social_comments_read on public.social_comments for select to authenticated
  using (social.can_view_post(post_id) and not social.blocked(user_id, (select auth.uid())));
create policy social_comments_add on public.social_comments for insert to authenticated with check (user_id = (select auth.uid()) and social.can_view_post(post_id));
create policy social_comments_drop on public.social_comments for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.social_posts t where t.id = post_id and t.author_id = (select auth.uid())));
create policy social_alerts_read on public.social_alerts for select to authenticated using (user_id = (select auth.uid()));
create policy social_alerts_mark on public.social_alerts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_alerts_drop on public.social_alerts for delete to authenticated using (user_id = (select auth.uid()));
create policy social_push_read on public.social_push for select to authenticated using (user_id = (select auth.uid()));
create policy social_push_drop on public.social_push for delete to authenticated using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit) values ('social-media', 'social-media', false, 26214400)
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;
create policy social_files_read on storage.objects for select to authenticated
  using (bucket_id = 'social-media' and (social.owns_file(name) or social.can_read_file(name)));
create policy social_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'social-media' and social.can_add_file(name));
create policy social_files_drop on storage.objects for delete to authenticated
  using (bucket_id = 'social-media' and social.owns_file(name));

create policy social_live_hear on realtime.messages for select to authenticated using (social.can_join_topic((select realtime.topic()), false));
create policy social_live_say on realtime.messages for insert to authenticated with check (social.can_join_topic((select realtime.topic()), true));

-- Functions: signed-in members only; the helpers that act are for the database alone.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'social' or (n.nspname = 'public' and p.proname like 'social\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' or f.proname in ('member','blocked','can_view','can_view_post','in_chat','can_read','can_read_file','can_add_file','owns_file','can_join_topic') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

select cron.schedule('social-sweep', '17 * * * *', $$
  delete from public.social_messages where expires_at < now();
  delete from public.social_posts where kind = 'story' and created_at < now() - interval '24 hours';
  delete from public.social_chats c where name is not null and not exists (select 1 from public.social_members where chat_id = c.id);
  delete from public.social_alerts where created_at < now() - interval '60 days';
  update public.social_calls set status = 'missed', ended_at = now() where status = 'ringing' and created_at < now() - interval '2 minutes';
  delete from public.social_calls where created_at < now() - interval '30 days';
$$);

select 'تم: صفحة التواصل جاهزة' as result;

-- ── from migrations/20261224160000_social_crew.sql ──────────────────────────────

-- The AI accounts of the social page (scripts/crew, supabase/functions/crew).
--
--  * Six accounts, each saying "ذكاء اصطناعي" in its own name and bio. Nobody
--    can sign in to them: no password, no identity, banned from signing in.
--  * They never like, follow or watch, so no number on the page is theirs
--    except their own posts and comments.
--  * They take no messages and no calls.
--  * Off until a site manager turns them on.
-- Needs 20261224070000_social.sql. Safe to run more than once.

create table if not exists public.social_crew (
  user_id uuid primary key references public.social_profiles(user_id) on delete cascade,
  key     text not null unique
);
create table if not exists public.social_crew_state (
  id        boolean primary key default true check (id),
  enabled   boolean not null default false,
  last_run  timestamptz,
  detail    text,
  asked_on  date not null default current_date, -- questions put to the language model today
  asked     integer not null default 0
);
insert into public.social_crew_state default values on conflict do nothing;
-- What went out, kept after the post is gone so nothing is repeated.
create table if not exists public.social_crew_log (
  slug       text primary key check (char_length(slug) <= 80),
  key        text not null,
  post_id    uuid references public.social_posts(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists social_crew_log_post_idx on public.social_crew_log (post_id);
-- Members' comments that were read, whether or not they got an answer.
create table if not exists public.social_crew_read (
  comment_id uuid primary key references public.social_comments(id) on delete cascade
);
do $$ declare t text; begin
  foreach t in array array['social_crew', 'social_crew_state', 'social_crew_log', 'social_crew_read'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- ── the accounts ────────────────────────────────────────────────────────────
do $$ declare m record; u uuid; begin
  for m in select * from (values
    (1, 'nabd',   'نبض',   'أخبار الأنمي والمانجا أول بأول.'),
    (2, 'mawid',  'موعد',  'مواعيد الحلقات والعد التنازلي للأعمال القادمة.'),
    (3, 'laghz',  'لغز',   'خمّن الأنمي من غلاف مشوش وثلاثة تلميحات.'),
    (4, 'sadara', 'صدارة', 'قوائم الأعلى تقييماً ومواجهات بين الأعمال.'),
    (5, 'dhikra', 'ذكرى',  'أعمال قديمة وجواهر مخفية تستحق المشاهدة.'),
    (6, 'majlis', 'مجلس',  'أفتح النقاش كل يوم، والكلمة لكم.')) v(n, key, name, does) loop
    u := ('00000000-0000-4a1a-8000-00000000000' || m.n)::uuid;
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, banned_until, confirmation_token, recovery_token, email_change_token_new, email_change)
      values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'crew-' || m.key || '@ai.invalid', '',
        '{"provider":"crew","providers":[]}', jsonb_build_object('full_name', m.name || ' (ذكاء اصطناعي)'),
        now(), now(), '2999-01-01', '', '', '', '')
      on conflict (id) do nothing;
    insert into public.profiles (id, email, full_name) values (u, 'crew-' || m.key || '@ai.invalid', m.name || ' (ذكاء اصطناعي)') on conflict (id) do nothing;
    insert into public.social_profiles (user_id, handle, display_name, bio, is_private)
      values (u, m.key || '_ai', m.name || ' (ذكاء اصطناعي)', 'حساب ذكاء اصطناعي من فريق My Zord. ' || m.does, false)
      on conflict (user_id) do update set display_name = excluded.display_name, bio = excluded.bio, is_private = false;
    insert into public.social_settings (user_id, dm_from, calls, show_online, show_read) values (u, 'none', false, false, false)
      on conflict (user_id) do update set dm_from = 'none', calls = false, show_online = false, show_read = false;
    insert into public.social_crew (user_id, key) values (u, m.key) on conflict (user_id) do nothing;
  end loop;
end $$;

-- ── what the crew function asks (service role only) ─────────────────────────
create or replace function public.crew_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('enabled', s.enabled, 'last_run', s.last_run, 'detail', s.detail,
    'asked', case when s.asked_on = current_date then s.asked else 0 end,
    'bytes', (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o, public.social_crew c
               where o.bucket_id = 'social-media' and o.name like 'post/' || c.user_id || '/%'),
    'members', (select jsonb_agg(jsonb_build_object('key', c.key, 'name', p.display_name, 'handle', p.handle, 'avatar_url', p.avatar_url, 'posts', p.posts, 'followers', p.followers,
                  'last_at', (select max(t.created_at) from public.social_posts t where t.author_id = c.user_id)) order by c.user_id)
                  from public.social_crew c join public.social_profiles p on p.user_id = c.user_id))
    from public.social_crew_state s;
$$;
-- One more question to the model, if today's allowance has room for it.
create or replace function public.crew_ask(p_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.social_crew_state set asked = case when asked_on = current_date then asked + 1 else 1 end, asked_on = current_date
   where asked_on <> current_date or asked < p_limit;
  return found;
end $$;
-- p: { slug, key, kind, body, media, work, comments: [{ key, body }] }
create or replace function public.crew_publish(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare who uuid; post uuid; c jsonb;
begin
  if not (select enabled from public.social_crew_state) then return null; end if;
  select user_id into strict who from public.social_crew where key = p->>'key';
  insert into public.social_crew_log (slug, key) values (p->>'slug', p->>'key') on conflict do nothing;
  if not found then return null; end if;
  insert into public.social_posts (author_id, kind, body, media, work)
    values (who, case when p->>'kind' = 'reel' then 'reel' else 'post' end, left(p->>'body', 2000), coalesce(p->'media', '[]'::jsonb), nullif(p->'work', 'null'::jsonb))
    returning id into post;
  update public.social_crew_log set post_id = post where slug = p->>'slug';
  for c in select * from jsonb_array_elements(coalesce(p->'comments', '[]'::jsonb)) limit 2 loop
    insert into public.social_comments (post_id, user_id, body)
      select post, m.user_id, left(btrim(c->>'body'), 500) from public.social_crew m
       where m.key = c->>'key' and m.user_id <> who and btrim(coalesce(c->>'body', '')) <> '';
  end loop;
  return post;
end $$;
-- Members' unread comments on the crew's recent posts. At most four answers to
-- a post, one to a member there, and none to someone who blocked the account.
create or replace function public.crew_waiting() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select c.id, m.key, p.handle, c.body as comment, t.body as post
      from public.social_comments c
      join public.social_posts t on t.id = c.post_id
      join public.social_crew m on m.user_id = t.author_id
      join public.social_profiles p on p.user_id = c.user_id
     where (select enabled from public.social_crew_state) and c.created_at > now() - interval '2 days'
       and not exists (select 1 from public.social_crew k where k.user_id = c.user_id)
       and not exists (select 1 from public.social_crew_read r where r.comment_id = c.id)
       and not social.blocked(c.user_id, t.author_id)
       and (select count(*) from public.social_comments a where a.post_id = t.id and a.user_id = t.author_id) < 4
       and not exists (select 1 from public.social_comments a where a.post_id = t.id and a.user_id = t.author_id and left(a.body, length(p.handle) + 2) = '@' || p.handle || ' ')
     order by c.created_at limit 6) x;
$$;
-- p: [{ id, body }]; an empty body means read, no answer.
create or replace function public.crew_reply(p jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r jsonb; n integer := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    insert into public.social_crew_read (comment_id) select id from public.social_comments where id = (r->>'id')::uuid on conflict do nothing;
    if found and btrim(coalesce(r->>'body', '')) <> '' then
      insert into public.social_comments (post_id, user_id, body)
        select t.id, t.author_id, left('@' || p2.handle || ' ' || btrim(r->>'body'), 500)
          from public.social_comments c join public.social_posts t on t.id = c.post_id
          join public.social_crew k on k.user_id = t.author_id
          join public.social_profiles p2 on p2.user_id = c.user_id
         where c.id = (r->>'id')::uuid;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
-- Clips older than 45 days go, sooner if they pass 150 MB together. Returns the
-- files that no post needs any more, for the function to delete.
create or replace function public.crew_tidy() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.social_posts t using (
    select p.id, p.created_at, sum(coalesce((p.media->0->>'size')::bigint, 0)) over (order by p.created_at desc, p.id) as total
      from public.social_posts p join public.social_crew c on c.user_id = p.author_id where p.kind = 'reel') old
   where t.id = old.id and (old.created_at < now() - interval '45 days' or old.total > 150 * 1024 * 1024);
  return (select coalesce(jsonb_agg(f.name), '[]'::jsonb) from (
    select o.name from storage.objects o join public.social_crew c on o.name like 'post/' || c.user_id || '/%'
     where o.bucket_id = 'social-media' and o.created_at < now() - interval '3 hours'
       and not exists (select 1 from public.social_posts t, jsonb_array_elements(t.media) m where t.author_id = c.user_id and o.name in (m->>'path', m->>'poster'))
     limit 200) f);
end $$;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'crew\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- Answers: looked for every ten minutes, and nothing is called when nobody commented.
select cron.schedule('social-crew-talk', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/crew',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{"action":"talk"}'::jsonb, timeout_milliseconds := 60000)
  where public.crew_waiting() <> '[]'::jsonb;
$$);

select 'تم: حسابات الذكاء الاصطناعي جاهزة، ومتوقفة حتى تشغّلها من صفحة الإدارة' as result;

-- ── from migrations/20261224170000_social_topics.sql ────────────────────────────

-- Hashtags, the most engaging posts, talks about a title, spoiler covers,
-- reactions to messages and editing them. Run after 20261224070000_social.sql.
-- Safe to run again; nothing is deleted.

alter table public.social_posts add column if not exists tags text[] not null default '{}';
alter table public.social_posts add column if not exists work_key text;
alter table public.social_posts add column if not exists spoiler boolean not null default false;
create index if not exists social_posts_tags_idx on public.social_posts using gin (tags);
create index if not exists social_posts_work_idx on public.social_posts (work_key, created_at desc) where work_key is not null;
alter table public.social_messages add column if not exists reactions jsonb not null default '{}'::jsonb; -- { member id: emoji }
alter table public.social_messages add column if not exists edited_at timestamptz;

-- #word in the text is a tag: Latin, Arabic, Japanese or Chinese letters, digits
-- and _, 2 to 40 long, not digits alone. src/lib/social/format.js reads them the same way.
create or replace function social.tags_in(body text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(t), '{}') from (
    select t from (
      select lower(m[2]) as t, min(n) as n
        from regexp_matches(coalesce(body, ''), '(^|[^0-9A-Za-z_&/#\u00C0-\u024F\u0621-\u064A\u0660-\u0669\u0671-\u06D3])#([0-9A-Za-z_\u00C0-\u024F\u0621-\u064A\u0660-\u0669\u0671-\u06D3\u3040-\u30FF\u4E00-\u9FFF]{2,40})', 'g') with ordinality r(m, n)
       group by 1) a
     where t !~ '^[0-9_\u0660-\u0669]+$' order by n limit 10) b;
$$;
-- A film is the same title as its anime entry.
create or replace function social.work_key(w jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when w is null then null else case w->>'type' when 'movie' then 'anime' else w->>'type' end || ':' || coalesce(w->>'source', '') || ':' || (w->>'id') end;
$$;
-- Runs after social_post_check, which has cleaned the work by then.
create or replace function social.label_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.tags := social.tags_in(new.body);
  new.work_key := social.work_key(new.work);
  return new;
end $$;
create or replace trigger social_post_label before insert on public.social_posts for each row execute function social.label_post();
update public.social_posts set tags = social.tags_in(body), work_key = social.work_key(work)
 where tags is distinct from social.tags_in(body) or work_key is distinct from social.work_key(work);
grant insert (spoiler) on public.social_posts to authenticated;

-- The AI accounts have ids of this shape; what they do never lifts a post.
create or replace function social.is_ai(u uuid) returns boolean
language sql immutable set search_path = '' as $$ select u::text like '00000000-0000-4a1a-8000-%' $$;
-- One like is a point and each person talking is two. The author does not count.
create or replace function social.heat(p uuid, author uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.social_likes where post_id = p and user_id <> author and not social.is_ai(user_id))
       + 2 * (select count(distinct user_id) from public.social_comments where post_id = p and user_id <> author and not social.is_ai(user_id));
$$;

-- Posts and reels under a tag, about a title, or everywhere, newest first or by
-- engagement within a day, a week or since the start (p_sort: new, day, week, all).
create or replace function public.social_browse(p_tag text default null, p_work text default null, p_sort text default 'new', p_skip integer default 0, p_limit integer default 12) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.heat desc, x.created_at desc, x.id), '[]'::jsonb) from (
    select t.id, t.created_at, t.heat, to_jsonb(t) - 'heat' || jsonb_build_object(
      'seen', exists (select 1 from public.social_views v where v.post_id = t.id and v.user_id = auth.uid()),
      'liked', exists (select 1 from public.social_likes l where l.post_id = t.id and l.user_id = auth.uid()),
      'author', jsonb_build_object('user_id', a.user_id, 'handle', a.handle, 'display_name', a.display_name, 'avatar_url', a.avatar_url,
        'i_follow', (select f.status from public.social_follows f where f.follower_id = auth.uid() and f.followee_id = a.user_id))) as j
      from (select s.*, case when p_sort in ('day', 'week', 'all') then social.heat(s.id, s.author_id) else 0 end as heat
              from public.social_posts s
             where s.kind <> 'story'
               and (p_tag is null or s.tags @> array[lower(p_tag)])
               and (p_work is null or s.work_key = p_work)
               and s.created_at > case p_sort when 'day' then now() - interval '1 day' when 'week' then now() - interval '7 days' else '-infinity'::timestamptz end) t
      join public.social_profiles a on a.user_id = t.author_id
     where social.member() and social.can_view(t.author_id)
       and (t.heat > 0 or p_sort = 'new' or p_tag is not null or p_work is not null)
     order by t.heat desc, t.created_at desc, t.id
     offset least(greatest(coalesce(p_skip, 0), 0), 2000) limit least(greatest(coalesce(p_limit, 12), 1), 30)) x;
$$;

-- What members talk about: tags of the last 30 days by how many people used
-- them, and titles by how many posts and answers they have.
create or replace function public.social_trends() returns jsonb
language sql stable security definer set search_path = '' as $$
  with seen as materialized (
    select s.id, s.author_id, s.tags, s.work_key, s.work, s.comments, s.created_at from public.social_posts s
     where social.member() and s.kind <> 'story' and s.created_at > now() - interval '30 days'
       and (s.work_key is not null or s.tags <> '{}') and social.can_view(s.author_id)
     order by s.created_at desc limit 1000)
  select jsonb_build_object(
    'tags', coalesce((select jsonb_agg(jsonb_build_object('tag', t, 'posts', n) order by people desc, n desc, t) from (
       select t, count(*) as n, count(distinct author_id) as people from seen, unnest(tags) t group by t order by people desc, n desc, t limit 12) a), '[]'::jsonb),
    'works', coalesce((select jsonb_agg(jsonb_build_object('key', work_key, 'work', work, 'posts', n, 'comments', c, 'last_at', last_at) order by n + c desc, last_at desc) from (
       select work_key, (array_agg(work order by created_at desc))[1] as work, count(*) as n, sum(comments) as c, max(created_at) as last_at
         from seen where work_key is not null group by work_key order by count(*) + sum(comments) desc, max(created_at) desc limit 30) b), '[]'::jsonb));
$$;

-- One emoji from each person; null takes it back.
create or replace function public.social_react(p_id uuid, p_emoji text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m public.social_messages; u uuid;
begin
  if p_emoji is not null and p_emoji not in ('❤️', '😂', '🔥', '😮', '😢', '👍') then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into m from public.social_messages where id = p_id for update;
  if not found or m.kind = 'call' or m.deleted_at is not null or not social.can_read(m.chat_id, m.created_at) or not social.can_write(m.chat_id)
     or (select status from public.social_chats where id = m.chat_id) <> 'open' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.social_messages set reactions = case when p_emoji is null then reactions - me::text else reactions || jsonb_build_object(me::text, p_emoji) end
   where id = p_id returning * into m;
  for u in select * from social.people_in(m.chat_id) loop
    perform social.tell(u, 'reaction', jsonb_build_object('id', m.id, 'chat_id', m.chat_id, 'reactions', m.reactions, 'by', me, 'emoji', p_emoji));
  end loop;
end $$;

-- A text can be put right for an hour; it is marked as edited.
create or replace function public.social_edit(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.social_messages; u uuid;
begin
  if btrim(coalesce(p_body, '')) = '' or char_length(p_body) > 4000 then raise exception 'empty' using errcode = '22023'; end if;
  update public.social_messages set body = p_body, edited_at = now()
   where id = p_id and sender_id = auth.uid() and kind = 'text' and deleted_at is null and created_at > now() - interval '1 hour' and social.can_write(chat_id)
   returning * into m;
  if not found then raise exception 'edit_late' using errcode = '42501'; end if;
  for u in select * from social.people_in(m.chat_id) loop
    perform social.tell(u, 'edited', jsonb_build_object('id', m.id, 'chat_id', m.chat_id, 'body', m.body, 'edited_at', m.edited_at));
  end loop;
end $$;

-- A call settled on one device stops ringing on the member's others.
create or replace function public.social_call_set(p_call uuid, p_action text, p_device text default null) returns public.social_calls
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); k public.social_calls;
begin
  select * into k from public.social_calls where id = p_call and me in (caller_id, callee_id) for update;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_action = 'accept' then
    if k.status <> 'ringing' or me <> k.callee_id or k.created_at < now() - interval '1 minute' then raise exception 'call_over' using errcode = '42501'; end if;
    update public.social_calls set status = 'active', answered_at = now() where id = p_call returning * into k;
    perform social.push(k.callee_id, k.caller_id, 'answered', '/social/chat/' || k.chat_id, 'call-' || k.id);
  elsif p_action = 'end' then
    if k.status not in ('ringing', 'active') then return k; end if;
    update public.social_calls set ended_at = now(),
           status = case when k.status = 'active' then 'ended' when me = k.callee_id then 'declined' else 'missed' end
     where id = p_call returning * into k;
    insert into public.social_messages (id, chat_id, sender_id, kind, media, created_at)
    values (gen_random_uuid(), k.chat_id, k.caller_id, 'call', jsonb_build_object('kind', k.kind, 'status', k.status,
      'secs', coalesce(extract(epoch from k.ended_at - k.answered_at)::int, 0)), clock_timestamp());
    if k.status = 'missed' then
      perform social.push(k.callee_id, k.caller_id, 'missed_call', '/social/chat/' || k.chat_id, 'call-' || k.id);
    elsif k.status = 'declined' then
      perform social.push(k.callee_id, k.caller_id, 'declined', '/social/chat/' || k.chat_id, 'call-' || k.id);
    end if;
  else
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform social.tell(k.caller_id, 'call_state', to_jsonb(k) || jsonb_build_object('device', p_device));
  perform social.tell(k.callee_id, 'call_state', to_jsonb(k) || jsonb_build_object('device', p_device));
  return k;
end $$;

-- Declining from the notification itself, without opening the app. Only the
-- `social` function may ask, after checking the notification's signature.
create or replace function public.social_call_decline(p_call uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.social_calls;
begin
  select * into k from public.social_calls where id = p_call and status = 'ringing';
  if not found then return; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', k.callee_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', k.callee_id::text, true);
  perform public.social_call_set(p_call, 'end', null);
end $$;
revoke all on function public.social_call_decline(uuid) from public, anon, authenticated;
grant execute on function public.social_call_decline(uuid) to service_role;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname, p.proname) in (('social','tags_in'), ('social','work_key'), ('social','label_post'), ('social','is_ai'), ('social','heat'),
              ('public','social_browse'), ('public','social_trends'), ('public','social_react'), ('public','social_edit')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
notify pgrst, 'reload schema';

select 'تم: الوسوم والنقاشات والتفاعلات جاهزة' as result;

-- ── from migrations/20261224180000_social_crew_talk.sql ─────────────────────────

-- The AI accounts: new names, private messages answered, their posts in every
-- member's Following feed, and shifts started on time.
-- Run after 20261224160000_social_crew.sql. Safe to run again; nothing is deleted.

do $$ declare m record; u uuid; full_name_ text; begin
  for m in select * from (values
    (1, 'nabd',   'zajil',   'زاجل',  'حمامة الأخبار: أخبار الأنمي والمانجا أول بأول.'),
    (2, 'mawid',  'tiktak',  'تكتك',  'المنبّه الذي لا ينام: مواعيد الحلقات والعد التنازلي.'),
    (3, 'laghz',  'fazzur',  'فزّور',  'قط الألغاز: خمّن الأنمي من غلاف مشوش وثلاثة تلميحات.'),
    (4, 'sadara', 'shahin',  'شاهين', 'صقر القوائم: الأعلى تقييماً ومواجهات بين الأعمال.'),
    (5, 'dhikra', 'ateeq',   'عتيق',  'سلحفاة تتذكر: أعمال قديمة وجواهر مخفية.'),
    (6, 'majlis', 'dardash', 'دردش',  'ببغاء النقاش: أفتح الحديث كل يوم، والكلمة لكم.')) v(n, key, handle, name, does) loop
    u := ('00000000-0000-4a1a-8000-00000000000' || m.n)::uuid;
    full_name_ := m.name || ' (ذكاء اصطناعي)';
    update public.social_profiles set display_name = full_name_, bio = 'حساب ذكاء اصطناعي من فريق My Zord. ' || m.does || ' راسلني أو علّق وسأرد.' where user_id = u;
    update public.social_profiles set handle = m.handle || '_ai' where user_id = u and not exists (select 1 from public.social_profiles where handle = m.handle || '_ai');
    update public.profiles set full_name = full_name_ where id = u;
    update auth.users set raw_user_meta_data = jsonb_build_object('full_name', full_name_) where id = u;
    update public.social_settings set dm_from = 'everyone', calls = false, show_online = false, show_read = false where user_id = u;
  end loop;
end $$;

-- Following also carries the AI accounts, so their posts are seen without following them.
create or replace function public.social_feed(p_kind text, p_scope text, p_before timestamptz default null, p_limit integer default 12, p_post uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select t.created_at, to_jsonb(t) || jsonb_build_object(
      'seen', exists (select 1 from public.social_views v where v.post_id = t.id and v.user_id = auth.uid()),
      'liked', exists (select 1 from public.social_likes l where l.post_id = t.id and l.user_id = auth.uid()),
      'author', jsonb_build_object('user_id', a.user_id, 'handle', a.handle, 'display_name', a.display_name, 'avatar_url', a.avatar_url,
        'i_follow', (select f.status from public.social_follows f where f.follower_id = auth.uid() and f.followee_id = a.user_id))) as j
      from public.social_posts t join public.social_profiles a on a.user_id = t.author_id
     where social.member()
       and (p_post is null or t.id = p_post)
       and case when p_kind is null then t.kind <> 'story' or p_post is not null else t.kind = p_kind end
       and (t.kind <> 'story' or t.created_at > now() - interval '24 hours')
       and (p_before is null or t.created_at < p_before)
       and case p_scope when 'explore' then true
             when 'home' then t.author_id = auth.uid() or social.follows(auth.uid(), t.author_id)
               or exists (select 1 from public.social_crew k where k.user_id = t.author_id)
             else t.author_id::text = p_scope end
       and social.can_view(t.author_id)
     order by t.created_at desc limit least(greatest(coalesce(p_limit, 12), 1), 30)) x;
$$;

-- Private messages to an AI account that it has not read yet. At most twenty
-- answers to one member a day from each account.
create or replace function public.crew_waiting_dm() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select c.id as chat, l.id as msg, m.key, coalesce(l.body, '(أرسل مرفقاً)') as message,
      (select jsonb_agg(h.line order by h.created_at) from (
         select h.created_at, case when h.sender_id = m.user_id then 'أنت: ' else 'العضو: ' end || left(coalesce(h.body, '(مرفق)'), 200) as line
           from public.social_messages h where h.chat_id = c.id and h.id <> l.id and h.deleted_at is null and (h.expires_at is null or h.expires_at > now())
          order by h.created_at desc limit 6) h) as history,
      (select jsonb_agg(left(p.body, 160)) from (select body from public.social_posts where author_id = m.user_id order by created_at desc limit 3) p) as posts
      from public.social_chats c
      join public.social_crew m on m.user_id in (c.user_a, c.user_b)
      join lateral (select * from public.social_messages s where s.chat_id = c.id and s.deleted_at is null
                     and (s.expires_at is null or s.expires_at > now()) order by s.created_at desc limit 1) l on true
     where (select enabled from public.social_crew_state) and l.sender_id <> m.user_id and l.created_at > now() - interval '1 day'
       and l.created_at > coalesce(case when c.user_a = m.user_id then c.read_a else c.read_b end, '-infinity')
       and not social.blocked(c.user_a, c.user_b)
       and (select count(*) from public.social_messages r where r.chat_id = c.id and r.sender_id = m.user_id and r.created_at > now() - interval '1 day') < 20
     order by l.created_at limit 5) x;
$$;
-- p: [{ chat, msg, body }]
create or replace function public.crew_dm_reply(p jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r jsonb; c public.social_chats; who uuid; at_ timestamptz; n integer := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    select * into c from public.social_chats where id = (r->>'chat')::uuid for update;
    select user_id into who from public.social_crew where user_id in (c.user_a, c.user_b);
    select created_at into at_ from public.social_messages where id = (r->>'msg')::uuid and chat_id = c.id;
    if who is null or at_ is null or at_ <= coalesce(case when c.user_a = who then c.read_a else c.read_b end, '-infinity') then continue; end if;
    update public.social_chats set status = 'open', requested_by = null,
      read_a = case when user_a = who then at_ else read_a end, read_b = case when user_b = who then at_ else read_b end where id = c.id;
    if btrim(coalesce(r->>'body', '')) <> '' then
      insert into public.social_messages (id, chat_id, sender_id, kind, body, reply_to, created_at, expires_at)
      values (gen_random_uuid(), c.id, who, 'text', left(btrim(r->>'body'), 1000), null, clock_timestamp(),
              case when c.ttl_hours is not null then now() + make_interval(hours => c.ttl_hours) end);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'crew\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- Answers within a minute, and nothing is called when nothing waits.
select cron.schedule('social-crew-talk', '* * * * *', $$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/crew',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{"action":"talk"}'::jsonb, timeout_milliseconds := 60000)
  where public.crew_waiting_dm() <> '[]'::jsonb or public.crew_waiting() <> '[]'::jsonb;
$$);
-- GitHub's own schedule runs hours late or not at all, so the database starts each shift.
select cron.schedule('social-crew-shift', '20 7,13,17 * * *', $$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/crew',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{"action":"shift"}'::jsonb, timeout_milliseconds := 30000);
$$);

select 'تم: الأسماء الجديدة والرد على الرسائل' as result;
