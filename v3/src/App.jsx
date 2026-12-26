import { useState } from 'react';
import { MessageCircle, Clapperboard, Phone, Sparkles, User } from 'lucide-react';
import Logo from './Logo.jsx';

const TABS = [
  { id: 'chats', label: 'المحادثات', Icon: MessageCircle },
  { id: 'reels', label: 'الريلز', Icon: Clapperboard },
  { id: 'calls', label: 'المكالمات', Icon: Phone },
  { id: 'filters', label: 'الفلاتر', Icon: Sparkles },
  { id: 'me', label: 'أنا', Icon: User },
];

function Placeholder({ title, note }) {
  return (
    <div className="card">
      <h1>{title}</h1>
      <p>{note}</p>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState('chats');

  return (
    <div className="shell">
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(10px + var(--safe-top)) 16px 10px' }}>
        <Logo size={34} wordmark />
      </header>

      <main className="screen">
        {tab === 'chats' && <Placeholder title="المحادثات" note="قائمة المحادثات تُبنى في المرحلة الثانية: نص وصور وصوت ومجموعات." />}
        {tab === 'reels' && <Placeholder title="الريلز" note="تغذية رأسية ومشغّل وتسجيل في المرحلة الثالثة." />}
        {tab === 'calls' && <Placeholder title="المكالمات" note="مكالمات صوت وفيديو عبر WebRTC في المرحلة الرابعة." />}
        {tab === 'filters' && <Placeholder title="الفلاتر" note="تتبّع الوجه وقناع على الكاميرا ومغيّر الصوت في المرحلة الخامسة." />}
        {tab === 'me' && <Placeholder title="حسابي" note="الملف والإعدادات والإشعارات في المرحلة الأخيرة." />}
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
