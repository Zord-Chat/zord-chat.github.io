// Arabic and English. Texts sit beside their use; this only holds the choice.
import { useSyncExternalStore } from 'react';

const KEY = 'zc_lang';
const subs = new Set();
const read = () => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'; } catch { return 'ar'; } };
let lang = typeof window === 'undefined' ? 'ar' : read();
export const getLang = () => lang;
export function setLang(next) {
  lang = next === 'en' ? 'en' : 'ar';
  try { localStorage.setItem(KEY, lang); } catch { /* this visit only */ }
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  subs.forEach((f) => f());
}
const watch = (f) => { subs.add(f); return () => subs.delete(f); };
export function useLang() {
  const now = useSyncExternalStore(watch, getLang);
  return { lang: now, dir: now === 'en' ? 'ltr' : 'rtl', setLang };
}
