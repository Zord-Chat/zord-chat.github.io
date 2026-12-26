import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { account, supabase } from '@/api/base44Client';

const Auth = createContext(null);
export const useAuth = () => useContext(Auth);

/* Supabase leaves the one-time code and the link type in the address after it has
   exchanged them. Reloading or sharing that address would spend the same code a
   second time and land on "the code is wrong or has expired", so the address goes
   back to plain the moment the exchange has happened. */
const PARAMS = ['code', 'state', 'type', 'error', 'error_code', 'error_description'];
const HASHED = /(access_token|refresh_token|error_description|type=recovery)/;
const EN = () => document.documentElement.lang === 'en';

function tidy() {
  let url;
  try { url = new URL(window.location.href); } catch { return; }
  const inQuery = PARAMS.some((k) => url.searchParams.has(k));
  const inHash = HASHED.test(url.hash);
  if (!inQuery && !inHash) return;
  PARAMS.forEach((k) => url.searchParams.delete(k));
  if (inHash) url.hash = '';
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}

const DEAD = [EN() ? 'That link expired or was already used. Ask for a new one below.' : 'هذا الرابط منتهي أو مستعمل من قبل. اطلب رابطًا جديدًا من الأسفل.',
  EN() ? 'The link has expired or was opened in another browser. Ask for a new one below.' : 'انتهى الرابط أو فُتح في متصفح آخر. اطلب رابطًا جديدًا من الأسفل.'];

/** A link that came back refused says so before anything else. */
function linkError() {
  const p = new URLSearchParams(window.location.search);
  const said = `${p.get('error_description') || ''} ${p.get('error') || ''} ${p.get('error_code') || ''}`.trim();
  if (!said) return '';
  return /expired|invalid|not found|already/i.test(said) ? DEAD[0] : said;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined while unknown
  const [recovering, setRecovering] = useState(false);
  const [authError, setAuthError] = useState(linkError);
  const look = useCallback(() => {
    let done = false;
    const settle = (me) => {
      if (done) return;
      done = true;
      // A code in the address with no session behind it means the exchange was
      // refused: the link was old, or a different browser opened it.
      if (!me && new URLSearchParams(window.location.search).has('code')) setAuthError(DEAD[1]);
      tidy();
      setUser((now) => (me && now && me.id === now.id && me.profile_image === now.profile_image && me.full_name === now.full_name ? now : me));
    };
    // A blocked or slow network must not leave the splash on screen forever.
    const timer = setTimeout(() => settle(null), 7000);
    account.me().then((me) => { clearTimeout(timer); settle(me); }, () => { clearTimeout(timer); settle(null); });
  }, []);
  useEffect(() => {
    look();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') { setRecovering(true); setAuthError(''); tidy(); }
      // The client holds its lock while it tells us; ask only after it lets go.
      if (['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(event)) setTimeout(() => { if (event !== 'SIGNED_OUT') tidy(); look(); }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [look]);
  return (
    <Auth.Provider value={{ user: user || null, isAuthenticated: !!user, isLoadingAuth: user === undefined, recovering, authError,
      recovered: () => { setRecovering(false); setAuthError(''); tidy(); } }}>
      {children}
    </Auth.Provider>
  );
}
