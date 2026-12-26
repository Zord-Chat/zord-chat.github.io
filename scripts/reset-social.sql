-- Zordia reset — run this yourself, in the Supabase SQL editor, as the project owner.
--
-- Zordia shares one database (and one auth.users) with My Zord. Anything in
-- section B therefore takes My Zord accounts with it: libraries, favourites,
-- follows, the lot. Section A leaves the people and empties the room.
--
-- Nothing runs on its own. Read the counts, then keep one section and run it.

-- 0) What is here now ---------------------------------------------------------
select 'social_profiles' as table_name, count(*) from public.social_profiles
union all select 'social_posts', count(*) from public.social_posts
union all select 'social_comments', count(*) from public.social_comments
union all select 'social_likes', count(*) from public.social_likes
union all select 'social_chats', count(*) from public.social_chats
union all select 'social_messages', count(*) from public.social_messages
union all select 'social_calls', count(*) from public.social_calls
union all select 'media files', count(*) from storage.objects where bucket_id = 'social-media'
order by 1;

-- A) Everything members made, accounts kept ----------------------------------
-- Posts carry stories and reels too (kind = 'story' | 'reel' | 'post').
begin;

delete from public.social_alerts;
delete from public.social_push;
delete from public.social_reports;
delete from public.social_views;
delete from public.social_likes;
delete from public.social_comments;
delete from public.social_messages;
delete from public.social_calls;
delete from public.social_members;
delete from public.social_chats;
delete from public.social_posts;
delete from public.social_crew_state;
delete from public.social_crew_read;
delete from public.social_crew_log;
delete from public.social_crew;

-- The files those rows pointed at.
delete from storage.objects where bucket_id = 'social-media';

commit;

-- B) The accounts as well ----------------------------------------------------
-- This also deletes the same people from My Zord, because auth.users is shared.
-- Uncomment section B only after section A, and only if that is what you mean.
--
-- begin;
-- delete from public.social_alerts;
-- delete from public.social_push;
-- delete from public.social_reports;
-- delete from public.social_views;
-- delete from public.social_likes;
-- delete from public.social_comments;
-- delete from public.social_messages;
-- delete from public.social_calls;
-- delete from public.social_members;
-- delete from public.social_chats;
-- delete from public.social_posts;
-- delete from public.social_follows;
-- delete from public.social_blocks;
-- delete from public.social_settings;
-- delete from public.social_crew_state;
-- delete from public.social_crew_read;
-- delete from public.social_crew_log;
-- delete from public.social_crew;
-- delete from storage.objects where bucket_id = 'social-media';
-- -- Last, the people themselves. Every table that points at auth.users cascades.
-- delete from public.social_profiles;
-- delete from auth.users;
-- commit;
