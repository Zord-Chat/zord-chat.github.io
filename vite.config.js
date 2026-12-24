import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ command, mode }) => {
  const env = { ...loadEnv(mode, __dirname, ''), ...process.env };
  if (command === 'build' && !/^https:\/\//.test(env.VITE_SUPABASE_URL || '') && !env.ZC_LAB) throw new Error('VITE_SUPABASE_URL is missing.');
  const base = env.ZC_BASE || '/';
  const origin = env.ZC_ORIGIN || 'https://zord-chat.github.io';
  return {
    base,
    logLevel: 'error',
    plugins: [react(), { name: 'address', transformIndexHtml: (html) => html.replaceAll('%HOME%', origin + base) }],
    define: { __BUILD__: JSON.stringify(process.env.ZC_BUILD || String(Date.now())) },
    resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
    server: { port: 5210, host: 'localhost' },
    build: { chunkSizeWarningLimit: 1200 },
  };
});
