// Puts dist/ into a checkout of `main`. Old hashed files stay, because pages
// opened before the update still load them.
import { cpSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const site = process.argv[2];
if (!site || !existsSync(path.join(site, '.git'))) throw new Error('Name the folder that has main checked out.');
if (!existsSync('dist/index.html')) throw new Error('Run npm run build first.');
cpSync('dist', site, { recursive: true });
writeFileSync(path.join(site, 'README.md'), '# Zord Chat\n\nThe published site: https://zord-chat.github.io\n\nIts code is in the `source` branch.\n');
console.log('Copied. Commit and push that folder to publish.');
