import { useEffect, useState } from 'react';
import { Clapperboard, Home, MessageCircle, Phone, Sparkles, User } from 'lucide-react';
import Logo from './Logo.jsx';
import Auth from './Auth.jsx';
import Videos from './screens/Videos.jsx';
import Reels from './screens/Reels.jsx';
import Chats from './screens/Chats.jsx';
import { configured, supabase } from './lib/supabase.js';
import { ensureProfile } from './lib/chat.js';

const TABS = [
  { id: 'home', label: 'الرئيسية', Icon: Home },
  { id: 'reels', label: 'ريلز', Icon: Clapperboard },
  { id: 'chats', label: 'محادثات', Icon: MessageCircle },
  { id: 'calls', label: 'مكالمات', Icon: Phone },
  { id: 'me', label: 'أنا', Icon: User },
];

function Soon({ title, note, Icon }) {
  return (
    <div className="card soon">
      <Icon size={26} />
      <h1>{title}</h1>
      <p>{note}</p>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState('home');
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
            <p>التطبيق يحتاج عنوان Supabase ومفتاحه في ملف .env.</p>
          </div>
        </main>
      </div>
    );
  }

  if (!ready) return null;
  if (!session) return <Auth onDone={() => setTab('home')} />;

  return (
    <div className="shell">
      <header className="topbar">
        <Logo size={28} wordmark />
        <span className="topbar-tag">جديد</span>
      </header>

      <main className={tab === 'reels' ? 'screen flush' : 'screen'}>
        {tab === 'home' && <Videos me={session.user.id} />}
        {tab === 'reels' && <Reels me={session.user.id} />}
        {tab === 'chats' && (profile ? <Chats me={session.user} /> : <p className="muted">لحظة…</p>)}
        {tab === 'calls' && <Soon Icon={Phone} title="المكالمات" note="صوت وفيديو بين الأصدقاء. تُبنى في المرحلة القادمة." />}
        {tab === 'me' && (
          <div className="card">
            <div className="profile-head">
              <span className="avatar" style={{ width: 56, height: 56, fontSize: 22 }}>{String(profile?.name || '؟').charAt(0)}</span>
              <div>
                <h1>{profile?.name || 'حسابي'}</h1>
                <p>@{profile?.handle}</p>
              </div>
            </div>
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
