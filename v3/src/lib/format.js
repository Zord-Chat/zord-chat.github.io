/** Small helpers the chat screens share. Kept pure so the tests are cheap. */

export function clockOf(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function dayOf(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function dayLabel(iso, now = new Date()) {
  const day = dayOf(iso);
  if (!day) return '';
  if (day === dayOf(now.toISOString())) return 'اليوم';
  const yesterday = new Date(now.getTime() - 86400000);
  if (day === dayOf(yesterday.toISOString())) return 'أمس';
  return day;
}

/** Minutes and seconds, for a voice note. */
export function durationOf(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** A one-line preview for the conversation list. */
export function previewOf(message) {
  if (!message) return '';
  if (message.kind === 'photo') return 'صورة';
  if (message.kind === 'voice') return 'رسالة صوتية';
  return message.body || '';
}

/** Unread count for a member: messages after their last read, not their own. */
export function unreadCount(messages = [], member = {}, meId = '') {
  const since = member?.last_read_at ? new Date(member.last_read_at).getTime() : 0;
  return messages.filter((m) => m.sender_id !== meId && new Date(m.created_at).getTime() > since).length;
}
