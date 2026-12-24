import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { errorText, linkParts } from '../src/lib/social/format.js';
import { isBlocked } from '../src/lib/contentFilter.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('server refusals are named, raw text never shows', () => {
  assert.match(errorText(new Error('group_full')), /50/);
  assert.doesNotMatch(errorText(new Error('PGRST999 weird'), 'en'), /PGRST/);
});
test('only web addresses become links', () => assert.deepEqual(linkParts('javascript:alert(1)'), [{ text: 'javascript:alert(1)' }]));
test('18+ works stay hidden', () => { assert.ok(isBlocked({ title: 'Some Hentai' })); assert.ok(!isBlocked({ title: 'xxxHOLiC' })); });
test('the Android app and the site name each other', () => {
  const [link] = JSON.parse(read('public/.well-known/assetlinks.json'));
  assert.ok(read('android/app/build.gradle').includes(`applicationId '${link.target.package_name}'`));
  const { url } = JSON.parse(read('src/lib/social/brand.json'));
  assert.ok(read('android/app/src/main/res/values/strings.xml').includes(`>${url}<`));
});
