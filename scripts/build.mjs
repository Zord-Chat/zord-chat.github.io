// Builds the site into dist/: the page, its copy for deeper addresses, the
// manifest, and version.json, which open pages compare with their own build.
import { copyFileSync, writeFileSync } from 'node:fs';
process.env.ZC_BUILD = String(Date.now());
const { build, loadEnv } = await import('vite');
await build({ mode: 'production' });
const base = process.env.ZC_BASE || loadEnv('production', process.cwd(), 'ZC_').ZC_BASE || '/';
copyFileSync('dist/index.html', 'dist/404.html');
writeFileSync('dist/.nojekyll', '');
writeFileSync('dist/version.json', JSON.stringify({ build: process.env.ZC_BUILD }));
const icon = (src, sizes, purpose) => ({ src, sizes, type: 'image/png', purpose });
writeFileSync('dist/manifest.webmanifest', JSON.stringify({
  id: base, name: 'Zord Chat', short_name: 'Zord Chat', description: 'محادثات ومكالمات وقصص وريلز مع أصدقائك',
  start_url: base, scope: base, display: 'standalone', orientation: 'any', background_color: '#000000', theme_color: '#000000', dir: 'rtl', lang: 'ar', categories: ['social'],
  icons: [icon('icon-192.png', '192x192', 'any'), icon('icon-512.png', '512x512', 'any'), icon('icon-maskable-512.png', '512x512', 'maskable')],
  shortcuts: [{ name: 'ابحث عن أصدقاء', url: `${base}people` }, { name: 'ريلز', url: `${base}reels` }],
}, null, 2));
console.log(`Built for ${base}`);
