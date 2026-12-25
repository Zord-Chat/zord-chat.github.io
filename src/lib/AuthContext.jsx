import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { account, supabase } from '@/api/base44Client';

const Auth = createContext(null);
export const useAuth = () => useContext(Auth);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined while unknown
  const [recovering, setRecovering] = useState(false);
  const look = useCallback(() => {
    let done = false;
    const settle = (me) => {
      if (done) return;
      done = true;
      setUser((now) => (me && now && me.id === now.id && me.profile_image === now.profile_image && me.full_name === now.full_name ? now : me));
    };
    // A blocked or slow network must not leave the splash on screen forever.
    const timer = setTimeout(() => settle(null), 7000);
    account.me().then((me) => { clearTimeout(timer); settle(me); }, () => { clearTimeout(timer); settle(null); });
  }, []);
  useEffect(() => {
    look();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      // The client holds its lock while it tells us; ask only after it lets go.
      if (['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(event)) setTimeout(look, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [look]);
  return <Auth.Provider value={{ user: user || null, isAuthenticated: !!user, isLoadingAuth: user === undefined, recovering, recovered: () => setRecovering(false) }}>{children}</Auth.Provider>;
}
