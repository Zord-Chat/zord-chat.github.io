import test from 'node:test';
import assert from 'node:assert/strict';
import { agoOf, clockOf, dayLabel, durationOf, previewOf, unreadCount, viewsOf } from '../src/lib/format.js';

test('clockOf keeps two digits', () => {
  assert.equal(clockOf('2026-12-25T09:05:00Z').length, 5);
  assert.equal(clockOf('nonsense'), '');
});

test('dayLabel names today and yesterday', () => {
  const now = new Date('2026-12-25T12:00:00Z');
  assert.equal(dayLabel('2026-12-25T08:00:00Z', now), 'اليوم');
  assert.equal(dayLabel('2026-12-24T08:00:00Z', now), 'أمس');
  assert.equal(dayLabel('2026-12-01T08:00:00Z', now), '2026-12-01');
});

test('durationOf formats a voice note length', () => {
  assert.equal(durationOf(7), '0:07');
  assert.equal(durationOf(75), '1:15');
  assert.equal(durationOf(null), '0:00');
});

test('previewOf names media instead of showing an empty line', () => {
  assert.equal(previewOf({ kind: 'photo' }), 'صورة');
  assert.equal(previewOf({ kind: 'voice' }), 'رسالة صوتية');
  assert.equal(previewOf({ kind: 'text', body: 'مرحبا' }), 'مرحبا');
  assert.equal(previewOf(null), '');
});

test('unreadCount ignores my own messages and read ones', () => {
  const messages = [
    { sender_id: 'them', created_at: '2026-12-25T10:00:00Z' },
    { sender_id: 'me', created_at: '2026-12-25T10:01:00Z' },
    { sender_id: 'them', created_at: '2026-12-25T10:02:00Z' },
  ];
  assert.equal(unreadCount(messages, { last_read_at: '2026-12-25T09:00:00Z' }, 'me'), 2);
  assert.equal(unreadCount(messages, { last_read_at: '2026-12-25T10:01:30Z' }, 'me'), 1);
  assert.equal(unreadCount([], {}, 'me'), 0);
});

test('viewsOf shortens counters the way a feed reads them', () => {
  assert.equal(viewsOf(999), '999');
  assert.equal(viewsOf(1200), '1.2 ألف');
  assert.equal(viewsOf(12000), '12 ألف');
  assert.equal(viewsOf(2500000), '2.5 مليون');
  assert.equal(viewsOf(null), '0');
});

test('agoOf counts up from seconds to years', () => {
  const now = new Date('2026-12-26T12:00:00Z');
  assert.equal(agoOf('2026-12-26T11:59:30Z', now), 'الآن');
  assert.equal(agoOf('2026-12-26T11:40:00Z', now), 'قبل 20 دقيقة');
  assert.equal(agoOf('2026-12-26T06:00:00Z', now), 'قبل 6 ساعة');
  assert.equal(agoOf('2026-12-20T12:00:00Z', now), 'قبل 6 يوم');
  assert.equal(agoOf('nonsense', now), '');
});
