import { useEffect, useState } from 'react';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Download } from 'lucide-react';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { Toaster } from '@/components/ui/toaster';
import SocialHost from '@/components/social/SocialHost';
import { Choice, Group } from '@/components/social/SettingsView';
import { plain, useText } from '@/components/social/ui';
import { setLook, useLook } from '@/lib/look';
import Social from '@/pages/Social';
import Frame, { Rail } from './Frame';
import Mark from './Mark';
import SignIn from './SignIn';
import useFreshBuild from './useFreshBuild';

function Look() {
  const L = useText();
  const look = useLook();
  const [offer] = useState(() => (/Android/.test(navigator.userAgent) && !window.matchMedia('(display-mode: standalone)').matches));
  return <>
    <Group title={L('المظهر', 'Look')}><Choice title={L('الألوان', 'Colours')} value={look} onChange={setLook} options={[['auto', L('مثل الجهاز', 'As the device')], ['light', L('فاتح', 'Light')], ['dark', L('داكن', 'Dark')]]} /></Group>
    {offer && <Group title={L('تطبيق أندرويد', 'Android app')}><p className="py-3"><a href={`${import.meta.env.BASE_URL}zord-chat.apk`} download className={plain}><Download size={17} />{L('تنزيل ملف التثبيت (APK)', 'Download the installer (APK)')}</a></p></Group>}
  </>;
}

function Inside() {
  const { user, isLoadingAuth, recovering } = useAuth();
  const navigate = useNavigate();
  useFreshBuild();
  useEffect(() => {
    const go = (e) => { if (e.data?.type === 'navigate' && e.data.path?.startsWith('/')) navigate(e.data.path); };
    navigator.serviceWorker?.addEventListener('message', go);
    return () => navigator.serviceWorker?.removeEventListener('message', go);
  }, [navigate]);
  if (isLoadingAuth) return <div role="status" className="grid min-h-dvh place-items-center text-primary"><Mark size={84} className="animate-pulse" second="hsl(var(--primary))" /></div>;
  if (!user || recovering) return <SignIn key={recovering ? 'new' : 'in'} />;
  return <><Social Frame={Frame} Rail={Rail} settings={<Look />} /><SocialHost key={user.id} userId={user.id} /></>;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}><Inside /></BrowserRouter>
        <Toaster />
      </AuthProvider>
    </MotionConfig>
  );
}
