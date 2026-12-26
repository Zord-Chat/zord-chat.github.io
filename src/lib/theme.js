// Light, dark, or whatever the device says: one choice, kept between visits.
import { useSyncExternalStore } from 'react';

const KEY = 'zc_theme';
const subs = new Set();
const watch = (f) => { subs.add(f); return () => subs.delete(f); };
const media = window.matchMedia('(prefers-color-scheme: light)');
const stored = () => {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch { return 'system'; }
};

let choice = stored();
const darkNow = () => (choice === 'system' ? !media.matches : choice === 'dark');

function paint() {
  const dark = darkNow();
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.style.colorScheme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#f7f6f8');
}

paint();
media.addEventListener('change', () => { if (choice === 'system') { paint(); subs.forEach((f) => f()); } });

export const useDark = () => useSyncExternalStore(watch, darkNow);
export const getTheme = () => choice;
export const useTheme = () => useSyncExternalStore(watch, getTheme);

export function setTheme(next) {
  choice = next === 'light' || next === 'dark' ? next : 'system';
  try { localStorage.setItem(KEY, choice); } catch { /* this visit only */ }
  paint();
  subs.forEach((f) => f());
}

export const toggleTheme = () => setTheme(darkNow() ? 'light' : 'dark');
