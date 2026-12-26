-- Chats, members and messages. Every row is readable only by the people in
-- the chat, and only the author may rewrite a message.

create table if not exists public.z3_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique not null,
  name text not null,
  avatar text
);

create table if not exists public.z3_chats (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct', 'group')),
  title text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.z3_chat_members (
  chat_id uuid not null references public.z3_chats (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default 'epoch',
  primary key (chat_id, user_id)
);

create table if not exists public.z3_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.z3_chats (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('text', 'photo', 'voice')),
  body text,
  media_path text,
  created_at timestamptz not null default now()
);

create index if not exists z3_messages_chat_time on public.z3_messages (chat_id, created_at desc);
create index if not exists z3_members_user on public.z3_chat_members (user_id);

create or replace function public.z3_is_member(p_chat uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.z3_chat_members m where m.chat_id = p_chat and m.user_id = auth.uid());
$$;

alter table public.z3_profiles      enable row level security;
alter table public.z3_chats         enable row level security;
alter table public.z3_chat_members  enable row level security;
alter table public.z3_messages      enable row level security;

drop policy if exists z3_profiles_read on public.z3_profiles;
create policy z3_profiles_read on public.z3_profiles for select to authenticated using (true);

drop policy if exists z3_profiles_write on public.z3_profiles;
create policy z3_profiles_write on public.z3_profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists z3_chats_read on public.z3_chats;
create policy z3_chats_read on public.z3_chats for select to authenticated using (public.z3_is_member(id) or created_by = auth.uid());

drop policy if exists z3_chats_write on public.z3_chats;
create policy z3_chats_write on public.z3_chats for insert to authenticated with check (created_by = auth.uid());

drop policy if exists z3_members_read on public.z3_chat_members;
create policy z3_members_read on public.z3_chat_members for select to authenticated using (public.z3_is_member(chat_id));

drop policy if exists z3_members_write on public.z3_chat_members;
create policy z3_members_write on public.z3_chat_members for insert to authenticated with check (public.z3_is_member(chat_id));

drop policy if exists z3_members_self on public.z3_chat_members;
create policy z3_members_self on public.z3_chat_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists z3_messages_read on public.z3_messages;
create policy z3_messages_read on public.z3_messages for select to authenticated using (public.z3_is_member(chat_id));

drop policy if exists z3_messages_insert on public.z3_messages;
create policy z3_messages_insert on public.z3_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.z3_is_member(chat_id));

drop policy if exists z3_messages_edit on public.z3_messages;
create policy z3_messages_edit on public.z3_messages for update to authenticated
  using (sender_id = auth.uid()) with check (sender_id = auth.uid());

drop policy if exists z3_messages_delete on public.z3_messages;
create policy z3_messages_delete on public.z3_messages for delete to authenticated using (sender_id = auth.uid());

-- Open (or reuse) the direct chat between me and one other person.
create or replace function public.z3_open_direct(p_other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  found uuid;
begin
  if me is null or p_other is null or me = p_other then
    raise exception 'bad_request';
  end if;

  select c.id into found
  from public.z3_chats c
  join public.z3_chat_members a on a.chat_id = c.id and a.user_id = me
  join public.z3_chat_members b on b.chat_id = c.id and b.user_id = p_other
  where c.kind = 'direct'
  limit 1;

  if found is not null then
    return found;
  end if;

  insert into public.z3_chats (kind, created_by) values ('direct', me) returning id into found;
  insert into public.z3_chat_members (chat_id, user_id) values (found, me), (found, p_other);
  return found;
end $$;

-- Storage: photos and voice notes live in one bucket, owner-scoped.
insert into storage.buckets (id, name, public)
values ('z3-media', 'z3-media', false)
on conflict (id) do nothing;

drop policy if exists z3_media_read on storage.objects;
create policy z3_media_read on storage.objects for select to authenticated
  using (bucket_id = 'z3-media');

drop policy if exists z3_media_write on storage.objects;
create policy z3_media_write on storage.objects for insert to authenticated
  with check (bucket_id = 'z3-media' and owner = auth.uid());

-- Realtime for the two tables the interface watches.
alter publication supabase_realtime add table public.z3_messages;
alter publication supabase_realtime add table public.z3_chat_members;
