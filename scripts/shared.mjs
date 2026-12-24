// The pages and the engine are the same files in Zord Chat and in My Zord's
// Social section.   node scripts/shared.mjs pull|push|check <My Zord folder>
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [mode = 'check', other = '../lordzsx.github.io'] = process.argv.slice(2);
const there = path.resolve(other);
const SHARED = ['src/lib/social', 'src/components/social', 'src/pages/Social.jsx', 'src/lib/enterToSend.js', 'src/lib/relativeTime.js', 'src/lib/clipboard.js', 'src/hooks/useBodyScrollLock.js', 'src/components/GoogleIcon.jsx', 'src/components/CaptchaField.jsx', 'src/components/PageHead.jsx', 'src/components/ui/BottomSheet.jsx', 'src/styles/type.css'];
if (!existsSync(path.join(there, 'src/lib/social'))) throw new Error(`No My Zord project in ${there}`);

const files = (root, rel) => (statSync(path.join(root, rel)).isDirectory() ? readdirSync(path.join(root, rel)).flatMap((n) => files(root, path.join(rel, n))) : [rel]);
if (mode === 'check') {
  const bad = SHARED.flatMap((rel) => [...new Set([...files(here, rel), ...files(there, rel)])])
    .filter((f) => !existsSync(path.join(here, f)) || !existsSync(path.join(there, f)) || !readFileSync(path.join(here, f)).equals(readFileSync(path.join(there, f))));
  if (bad.length) { console.error(`Different in the two projects:\n${bad.join('\n')}`); process.exit(1); }
  console.log('The shared files match.');
} else {
  const [from, to] = mode === 'push' ? [here, there] : [there, here];
  for (const rel of SHARED) { rmSync(path.join(to, rel), { recursive: true, force: true }); cpSync(path.join(from, rel), path.join(to, rel), { recursive: true }); }
  console.log(mode === 'push' ? 'Sent to My Zord.' : 'Taken from My Zord.');
}
