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

/** 1200 -> "1.2 ألف", for counters under a video. */
export function viewsOf(n) {
  const num = Number(n) || 0;
  if (num < 1000) return String(num);
  if (num < 1e6) return `${(num / 1000).toFixed(num < 1e4 ? 1 : 0).replace(/\.0$/, '')} ألف`;
  return `${(num / 1e6).toFixed(1).replace(/\.0$/, '')} مليون`;
}

/** "قبل 3 دقائق" style ages, without a date library. */
export function agoOf(iso, now = new Date()) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((now.getTime() - t) / 1000));
  if (s < 60) return 'الآن';
  const m = Math.round(s / 60);
  if (m < 60) return `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} ساعة`;
  const d = Math.round(h / 24);
  if (d < 30) return `قبل ${d} يوم`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `قبل ${mo} شهر`;
  return `قبل ${Math.round(mo / 12)} سنة`;
}
