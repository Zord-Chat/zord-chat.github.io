import test from 'node:test';
import assert from 'node:assert/strict';
import { clockOf, dayLabel, durationOf, previewOf, unreadCount } from '../src/lib/format.js';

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
