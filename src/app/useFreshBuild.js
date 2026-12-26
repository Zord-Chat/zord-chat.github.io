import { useEffect } from 'react';

const busy = () => document.querySelector('[data-zord-call], [data-zord-overlay]') || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) || document.querySelector('#social-compose')?.value;

/** Coming back to a page older than the published one reloads it, never during a call or while writing. */
export default function useFreshBuild() {
  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    let last = Date.now();
    const look = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 60000) return;
      last = Date.now();
      const live = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store' }).then((r) => r.json(), () => null);
      if (live?.build && live.build !== __BUILD__ && !busy() && sessionStorage.getItem('zc_build') !== live.build) { sessionStorage.setItem('zc_build', live.build); window.location.reload(); }
    };
    const t = setInterval(look, 300000);
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, []);
}
