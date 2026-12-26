#!/usr/bin/env node
/**
 * One command, every copy of the site.
 *
 *   node scripts/build.mjs            both copies, plus the in-app zip
 *   node scripts/build.mjs --site     the web copy only (root + mirror)
 *   node scripts/build.mjs --app      the copy the APK serves
 *
 * The site talks about itself in absolute paths ("/assets/x.js"), which is right
 * at the root of a domain and wrong inside a folder on a mirror. So the web copy
 * is built against "./" and the copy the APK serves against "/assets/site/".
 */
import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { build } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const site = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'site');
const args = new Set(process.argv.slice(2));
const wants = (flag) => args.size === 0 || args.has(flag);

let webBuilt = null; // the web page, kept while the app copy takes its turn in dist/

const run = (cmd, list) => new Promise((ok, fail) => {
  const child = spawn(cmd, list, { cwd: root, stdio: 'inherit' });
  child.on('exit', (code) => (code === 0 ? ok() : fail(new Error(`${cmd} exited with ${code}`))));
});

const tidy = (html, base) => html
  .replaceAll(`${base.replace(/\/$/, '')}./`, base.replace(/\/$/, '')) // "/assets/site/./x" -> "/assets/site/x"
  .replaceAll('https://zord-chat.github.io./', 'https://zord-chat.github.io/'); // base "./" broke og:url

async function compile(base) {
  // index.source.html is the page as written; index.html is what the last build made of it.
  await copyFile(path.join(root, 'index.source.html'), path.join(root, 'index.html'));
  await build({ base }); // the config in vite.config.js does the rest
  const file = path.join(dist, 'index.html');
  await writeFile(file, tidy(await readFile(file, 'utf8'), base), 'utf8');
  return base;
}

async function web() {
  await compile('./');
  webBuilt = await readFile(path.join(dist, 'index.html'));
  await cp(path.join(dist, 'assets'), path.join(root, 'assets'), { recursive: true, force: true });
  for (const name of ['index.html', '404.html']) await cp(path.join(dist, 'index.html'), path.join(root, name));
  await cp(path.join(root, 'index.html'), path.join(root, 'cdn', 'index.html'));
  // The mirror keeps every earlier asset, so a page opened before the build still finds its own file.
  await cp(path.join(dist, 'assets'), path.join(root, 'cdn', 'assets'), { recursive: true, force: true });
  for (const icon of ['icon.svg', 'icon-192.png', 'icon-512.png', 'icon-180.png', 'badge-96.png']) {
    await cp(path.join(root, icon), path.join(root, 'cdn', icon), { force: true });
  }
  console.log('web: root, 404.html and cdn/ are up to date');
}

async function app() {
  await compile('/assets/site/');
  await rm(path.join(site, 'assets'), { recursive: true, force: true });
  await mkdir(site, { recursive: true });
  await cp(path.join(dist, 'assets'), path.join(site, 'assets'), { recursive: true });
  await cp(path.join(dist, 'index.html'), path.join(site, 'index.html'));
  // The worker, the manifest, the icons and the link files are not built; they ride along.
  for (const file of ['404.html', 'badge-96.png', 'diag.html', 'icon-180.png', 'icon-192.png', 'icon-512.png',
    'icon-maskable-512.png', 'icon.svg', 'llms.txt', 'manifest.webmanifest', 'sw.js', 'version.json', '.nojekyll']) {
    await cp(path.join(root, file), path.join(site, file), { force: true });
  }
  await cp(path.join(root, '.well-known'), path.join(site, '.well-known'), { recursive: true, force: true });
  await run('python3', ['scripts/ota.py', '--site', site, '--out', path.join(root, 'cdn', 'ota')]);
  // compile() staged the source shell into index.html; the web copy of it belongs there.
  if (webBuilt) await writeFile(path.join(root, 'index.html'), webBuilt);
  console.log('app: android/app/src/main/assets/site and cdn/ota are up to date (the APK needs a rebuild to carry it)');
}

if (wants('--site')) await web();
if (wants('--app')) await app();
