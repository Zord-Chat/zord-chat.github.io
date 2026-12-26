import { useEffect, useState } from 'react';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Download } from 'lucide-react';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { Toaster } from '@/components/ui/toaster';
import SocialHost from '@/components/social/SocialHost';
import { Group } from '@/components/social/SettingsView';
import { plain, useText } from '@/components/social/ui';
import Social from '@/pages/Social';
import Mark from './Mark';
import SignIn from './SignIn';
import useFreshBuild from './useFreshBuild';

function AndroidApp() {
  const L = useText();
  const [offer] = useState(() => (/Android/.test(navigator.userAgent) && !window.matchMedia('(display-mode: standalone)').matches));
  return offer ? <Group title={L('تطبيق أندرويد', 'Android app')}><p className="py-3"><a href={`${import.meta.env.BASE_URL}zord-chat.apk`} download className={plain}><Download size={17} />{L('تنزيل ملف التثبيت (APK)', 'Download the installer (APK)')}</a></p></Group> : null;
}

function Inside() {
  const { user, isLoadingAuth, recovering } = useAuth();
  const L = useText();
  const navigate = useNavigate();
  useFreshBuild();
  useEffect(() => {
    const go = (e) => { if (e.data?.type === 'navigate' && e.data.path?.startsWith('/')) navigate(e.data.path); };
    navigator.serviceWorker?.addEventListener('message', go);
    return () => navigator.serviceWorker?.removeEventListener('message', go);
  }, [navigate]);
  if (isLoadingAuth) return <div role="status" className="grid min-h-dvh place-items-center gap-4"><Mark size={84} className="zc-splash" /><p className="text-sm text-muted-foreground">{L('جارٍ الاتصال…', 'Connecting…')}</p></div>;
  if (!user || recovering) return <SignIn key={recovering ? 'new' : 'in'} />;
  return <><Social settings={<AndroidApp />} /><SocialHost key={user.id} userId={user.id} /></>;
}

/* The site is served from the root, from /cdn/ on a mirror, or from /assets/site/ inside
   the APK. A relative build base ("./") is not a router basename, so the prefix is read
   from the address the page was actually opened at. */
const BASE = new URL(import.meta.env.BASE_URL, document.baseURI).pathname.replace(/\/$/, '');

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <BrowserRouter basename={BASE || '/'}><Inside /></BrowserRouter>
        <Toaster />
      </AuthProvider>
    </MotionConfig>
  );
}
