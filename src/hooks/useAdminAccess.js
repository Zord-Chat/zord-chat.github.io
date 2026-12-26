import { useEffect, useState } from 'react';
import { supabase } from '@/api/base44Client';

/** Site managers read member reports here too. The database decides; this only shows the button. */
export function useAdminAccess() {
  const [me, setMe] = useState(null);
  useEffect(() => {
    let live = true;
    supabase.auth.getSession().then(({ data }) => data.session && supabase.from('profiles').select('role, suspended').eq('id', data.session.user.id).maybeSingle())
      .then((r) => { if (live) setMe(r?.data || null); }, () => {});
    return () => { live = false; };
  }, []);
  return { me };
}
