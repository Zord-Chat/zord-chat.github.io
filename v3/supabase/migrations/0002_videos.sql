-- Videos, reels, likes, comments, views and follows. Read is open to signed-in
-- people; writing is limited to the owner and to your own rows.

create table if not exists public.z3_videos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('video', 'reel')),
  title text not null,
  description text,
  path text not null,
  poster_path text,
  duration numeric,
  views integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.z3_video_likes (
  video_id uuid not null references public.z3_videos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (video_id, user_id)
);

create table if not exists public.z3_video_comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.z3_videos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.z3_follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id)
);

create index if not exists z3_videos_feed on public.z3_videos (kind, created_at desc);
create index if not exists z3_videos_owner on public.z3_videos (owner_id, created_at desc);
create index if not exists z3_comments_video on public.z3_video_comments (video_id, created_at desc);

alter table public.z3_videos         enable row level security;
alter table public.z3_video_likes    enable row level security;
alter table public.z3_video_comments enable row level security;
alter table public.z3_follows        enable row level security;

drop policy if exists z3_videos_read on public.z3_videos;
create policy z3_videos_read on public.z3_videos for select to authenticated using (true);

drop policy if exists z3_videos_own on public.z3_videos;
create policy z3_videos_own on public.z3_videos for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists z3_likes_read on public.z3_video_likes;
create policy z3_likes_read on public.z3_video_likes for select to authenticated using (true);

drop policy if exists z3_likes_own on public.z3_video_likes;
create policy z3_likes_own on public.z3_video_likes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists z3_comments_read on public.z3_video_comments;
create policy z3_comments_read on public.z3_video_comments for select to authenticated using (true);

drop policy if exists z3_comments_write on public.z3_video_comments;
create policy z3_comments_write on public.z3_video_comments for insert to authenticated with check (user_id = auth.uid());

drop policy if exists z3_comments_own on public.z3_video_comments;
create policy z3_comments_own on public.z3_video_comments for delete to authenticated using (user_id = auth.uid());

drop policy if exists z3_follows_read on public.z3_follows;
create policy z3_follows_read on public.z3_follows for select to authenticated using (true);

drop policy if exists z3_follows_own on public.z3_follows;
create policy z3_follows_own on public.z3_follows for all to authenticated
  using (follower_id = auth.uid()) with check (follower_id = auth.uid());

-- A view is a counter, not a table: anyone signed in may bump it once per load.
create or replace function public.z3_bump_view(p_video uuid)
returns void language sql security definer set search_path = public as $$
  update public.z3_videos set views = views + 1 where id = p_video;
$$;

insert into storage.buckets (id, name, public)
values ('z3-videos', 'z3-videos', false)
on conflict (id) do nothing;

drop policy if exists z3_videos_media_read on storage.objects;
create policy z3_videos_media_read on storage.objects for select to authenticated
  using (bucket_id = 'z3-videos');

drop policy if exists z3_videos_media_write on storage.objects;
create policy z3_videos_media_write on storage.objects for insert to authenticated
  with check (bucket_id = 'z3-videos' and owner = auth.uid());
