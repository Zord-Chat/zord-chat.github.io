import { supabase } from './supabase.js';

const ok = ({ data, error }) => {
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data;
};

export async function feed(kind = 'video', limit = 24) {
  const rows = ok(await supabase
    .from('z3_videos')
    .select('*, profile:z3_profiles(id, name, handle, avatar)')
    .eq('kind', kind)
    .order('created_at', { ascending: false })
    .limit(limit));
  return rows;
}

export const one = async (id) => ok(await supabase
  .from('z3_videos')
  .select('*, profile:z3_profiles(id, name, handle, avatar)')
  .eq('id', id)
  .single());

export async function upload(me, file, { kind, title, description, duration }) {
  const ext = (file.name || 'clip.mp4').split('.').pop().toLowerCase();
  const path = `${me}/${crypto.randomUUID()}.${ext}`;
  const up = await supabase.storage.from('z3-videos').upload(path, file, {
    contentType: file.type || 'video/mp4',
    upsert: false,
  });
  if (up.error) throw new Error(up.error.message);
  return ok(await supabase.from('z3_videos')
    .insert({ owner_id: me, kind, title, description, path, duration: duration || null })
    .select()
    .single());
}

export const playUrl = async (path) => {
  if (!path) return null;
  const { data } = await supabase.storage.from('z3-videos').createSignedUrl(path, 21600);
  return data?.signedUrl || null;
};

export const bumpView = (id) => supabase.rpc('z3_bump_view', { p_video: id });

export const likeCount = async (id) => {
  const { count } = await supabase.from('z3_video_likes').select('*', { count: 'exact', head: true }).eq('video_id', id);
  return count || 0;
};

export async function myLike(id, me) {
  const row = ok(await supabase.from('z3_video_likes').select('video_id').eq('video_id', id).eq('user_id', me).maybeSingle());
  return Boolean(row);
}

export async function toggleLike(id, me, liked) {
  if (liked) {
    await supabase.from('z3_video_likes').delete().eq('video_id', id).eq('user_id', me);
    return false;
  }
  await supabase.from('z3_video_likes').insert({ video_id: id, user_id: me });
  return true;
}

export const comments = async (id) => ok(await supabase
  .from('z3_video_comments')
  .select('*, profile:z3_profiles(id, name, handle)')
  .eq('video_id', id)
  .order('created_at', { ascending: false })
  .limit(100));

export const addComment = async (id, me, body) => ok(await supabase
  .from('z3_video_comments')
  .insert({ video_id: id, user_id: me, body })
  .select('*, profile:z3_profiles(id, name, handle)')
  .single());

export const following = async (me) => (ok(await supabase.from('z3_follows').select('followee_id').eq('follower_id', me)) || []).map((r) => r.followee_id);

export const toggleFollow = async (me, other, isFollowing) => {
  if (isFollowing) {
    await supabase.from('z3_follows').delete().eq('follower_id', me).eq('followee_id', other);
    return false;
  }
  await supabase.from('z3_follows').insert({ follower_id: me, followee_id: other });
  return true;
};
