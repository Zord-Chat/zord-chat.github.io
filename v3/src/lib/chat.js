import { supabase } from './supabase.js';

const ok = ({ data, error }) => {
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data;
};

export const myId = async () => (await supabase.auth.getUser()).data.user;

export async function ensureProfile(user) {
  const existing = ok(await supabase.from('z3_profiles').select('*').eq('id', user.id).maybeSingle());
  if (existing) return existing;
  const handle = String(user.email || user.id).split('@')[0].replace(/[^a-z0-9_]/gi, '').toLowerCase() || `zord${Math.floor(Math.random() * 9000) + 1000}`;
  return ok(await supabase.from('z3_profiles')
    .upsert({ id: user.id, handle, name: handle }, { onConflict: 'id' })
    .select().single());
}

export const people = async (q = '') => {
  let query = supabase.from('z3_profiles').select('*').limit(30).order('name');
  if (q) query = query.or(`name.ilike.%${q}%,handle.ilike.%${q}%`);
  return ok(await query);
};

export const openDirect = async (otherId) => ok(await supabase.rpc('z3_open_direct', { p_other: otherId }));

export async function listChats() {
  const rows = ok(await supabase.from('z3_chat_members').select('chat_id, last_read_at, chat:z3_chats(id, kind, title)').limit(200));
  const chats = rows.filter((r) => r.chat);
  if (!chats.length) return [];
  const ids = chats.map((c) => c.chat_id);
  const [members, messages] = await Promise.all([
    ok(await supabase.from('z3_chat_members').select('chat_id, user_id, profile:z3_profiles(id, name, handle, avatar)').in('chat_id', ids)),
    ok(await supabase.from('z3_messages').select('*').in('chat_id', ids).order('created_at', { ascending: false }).limit(400)),
  ]);
  return chats.map((row) => {
    const chatMembers = members.filter((m) => m.chat_id === row.chat_id);
    const chatMessages = messages.filter((m) => m.chat_id === row.chat_id);
    return {
      id: row.chat_id,
      kind: row.chat.kind,
      title: row.chat.title,
      members: chatMembers,
      last: chatMessages[0] || null,
      unread: chatMessages.filter((m) => new Date(m.created_at).getTime() > new Date(row.last_read_at || 0).getTime()).length,
    };
  }).sort((a, b) => String(b.last?.created_at || '').localeCompare(String(a.last?.created_at || '')));
}

export const listMessages = async (chatId, limit = 50) => ok(await supabase.from('z3_messages')
  .select('*').eq('chat_id', chatId).order('created_at', { ascending: false }).limit(limit)).reverse();

export const sendText = async (chatId, senderId, body) => ok(await supabase.from('z3_messages')
  .insert({ chat_id: chatId, sender_id: senderId, kind: 'text', body }).select().single());

export async function sendMedia(chatId, senderId, file, kind) {
  const ext = (file.name || kind === 'voice' ? 'webm' : 'jpg').split('.').pop();
  const path = `${chatId}/${crypto.randomUUID()}.${ext}`;
  const uploaded = await supabase.storage.from('z3-media').upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
  if (uploaded.error) throw new Error(uploaded.error.message);
  return ok(await supabase.from('z3_messages')
    .insert({ chat_id: chatId, sender_id: senderId, kind, media_path: path }).select().single());
}

export const mediaUrl = async (path) => {
  if (!path) return null;
  const { data } = await supabase.storage.from('z3-media').createSignedUrl(path, 3600);
  return data?.signedUrl || null;
};

export const markRead = async (chatId, userId) => supabase.from('z3_chat_members')
  .update({ last_read_at: new Date().toISOString() }).eq('chat_id', chatId).eq('user_id', userId);

export const searchMessages = async (q) => {
  if (!q) return [];
  return ok(await supabase.from('z3_messages').select('*').eq('kind', 'text')
    .ilike('body', `%${q}%`).order('created_at', { ascending: false }).limit(30));
};

export function watchMessages(chatId, onMessage) {
  const channel = supabase.channel(`z3:${chatId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'z3_messages', filter: `chat_id=eq.${chatId}` }, (payload) => onMessage(payload.new))
    .subscribe();
  return () => supabase.removeChannel(channel);
}
