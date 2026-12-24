// Light, dark, or as the device says.
import { useSyncExternalStore } from 'react';

const KEY = 'zc_look';
const night = window.matchMedia('(prefers-color-scheme: dark)');
const subs = new Set();
let look = 'auto';
try { look = localStorage.getItem(KEY) || 'auto'; } catch { /* default */ }
function paint() {
  const dark = look === 'dark' || (look === 'auto' && night.matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name=theme-color]').content = dark ? '#0a1519' : '#f3f8f8';
}
night.addEventListener('change', paint);
export function setLook(next) {
  look = next;
  try { localStorage.setItem(KEY, next); } catch { /* this visit only */ }
  paint(); subs.forEach((f) => f());
}
export const useLook = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => look);
