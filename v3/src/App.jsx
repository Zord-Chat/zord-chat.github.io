import { useEffect, useState } from 'react';
import { MessageCircle, Clapperboard, Phone, Sparkles, User } from 'lucide-react';
import Logo from './Logo.jsx';
import Auth from './Auth.jsx';
import Chats from './screens/Chats.jsx';
import { configured, supabase } from './lib/supabase.js';
import { ensureProfile } from './lib/chat.js';

const TABS = [
  { id: 'chats', label: 'المحادثات', Icon: MessageCircle },
  { id: 'reels', label: 'الريلز', Icon: Clapperboard },
  { id: 'calls', label: 'المكالمات', Icon: Phone },
  { id: 'filters', label: 'الفلاتر', Icon: Sparkles },
  { id: 'me', label: 'أنا', Icon: User },
];

function Soon({ title, note }) {
  return <div className="card"><h1>{title}</h1><p>{note}</p></div>;
}

export default function App() {
  const [tab, setTab] = useState('chats');
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!configured) { setReady(true); return undefined; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) { setProfile(null); return; }
    ensureProfile(session.user).then(setProfile).catch(() => setProfile(null));
  }, [session]);

  if (!configured) {
    return (
      <div className="shell">
        <main className="screen" style={{ display: 'grid', placeItems: 'center' }}>
          <div className="card" style={{ maxWidth: 420 }}>
            <Logo size={40} wordmark />
            <p>التطبيق يحتاج عنوان Supabase ومفتاحه. ضعهما في ملف .env ثم أعد التشغيل.</p>
          </div>
        </main>
      </div>
    );
  }

  if (!ready) return null;
  if (!session) return <Auth onDone={() => setTab('chats')} />;

  return (
    <div className="shell">
      <header className="topbar"><Logo size={30} wordmark /></header>
      <main className="screen">
        {tab === 'chats' && (profile ? <Chats me={session.user} /> : <p className="muted">لحظة…</p>)}
        {tab === 'reels' && <Soon title="الريلز" note="المرحلة الثالثة: تسجيل، رفع، تغذية رأسية، مشغل، تعليقات." />}
        {tab === 'calls' && <Soon title="المكالمات" note="المرحلة الرابعة: صوت وفيديو عبر WebRTC." />}
        {tab === 'filters' && <Soon title="الفلاتر" note="المرحلة الخامسة: تتبع الوجه، أقنعة، مغير صوت." />}
        {tab === 'me' && (
          <div className="card">
            <h1>{profile?.name || 'حسابي'}</h1>
            <p>@{profile?.handle}</p>
            <button type="button" className="link" onClick={() => supabase.auth.signOut()}>خروج</button>
          </div>
        )}
      </main>
      <nav className="tabs">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} type="button" className="tab" data-on={tab === id} onClick={() => setTab(id)}>
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
