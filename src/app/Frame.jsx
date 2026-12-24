import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bell, Clapperboard, MessageCircle, Newspaper, Plus, Search, Settings } from 'lucide-react';
import { announce, useBadge } from '@/lib/social/live';
import { shortNumber } from '@/lib/social/format';
import { Composer, forgetPosts } from '@/components/social/Posts';
import { Avatar, iconBtn, useText } from '@/components/social/ui';
import Mark from './Mark';

const slide = { type: 'spring', stiffness: 460, damping: 34 };
const Dot = ({ n }) => (n > 0 ? <span className="absolute -end-2.5 -top-2 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-apricot px-1 text-[11px] font-bold leading-none text-petrol">{shortNumber(n)}</span> : null);

function usePlaces(view) {
  const L = useText();
  const badge = useBadge();
  return {
    main: [
      { to: '/', on: view === '' || view === 'chat', Icon: MessageCircle, text: L('المحادثات', 'Chats'), n: badge.chats },
      { to: '/feed', on: ['feed', 'post', 'tag', 'talk'].includes(view), Icon: Newspaper, text: L('المنشورات', 'Posts') },
      { to: '/reels', on: view === 'reels', Icon: Clapperboard, text: L('ريلز', 'Reels') },
    ],
    extra: [
      { to: '/people', on: view === 'people', Icon: Search, text: L('البحث', 'Search') },
      { to: '/alerts', on: view === 'alerts', Icon: Bell, text: L('التنبيهات', 'Alerts'), n: badge.alerts },
    ],
  };
}

/** The petrol column beside every page on a computer. */
export function Rail({ view, arg, me, onWrite }) {
  const L = useText();
  const { main, extra } = usePlaces(view);
  const mine = view === 'u' && arg === me.handle;
  return (
    <aside dir={L.dir} className="zc-rail fixed inset-y-0 start-0 z-[31] w-[92px] flex-col items-center gap-1 overflow-y-auto bg-dock py-5 text-white" style={{ scrollbarWidth: 'none' }}>
      <Link to="/" aria-label="Zord Chat" className="mb-4 grid h-14 w-14 shrink-0 place-items-center"><Mark size={42} /></Link>
      {[...main, ...extra].map(({ to, on, Icon, text, n }) => (
        <Link key={to} to={to} aria-current={on ? 'page' : undefined} className="group flex w-full shrink-0 flex-col items-center gap-1 py-1.5 text-[11.5px] font-medium">
          <span className={`relative grid h-9 w-14 place-items-center rounded-full transition-colors ${on ? '' : 'group-hover:bg-white/[0.09]'}`}>{on && <motion.i layoutId="zc-rail" transition={slide} className="absolute inset-0 rounded-full bg-white/[0.18]" />}<span className="relative"><Icon size={21} strokeWidth={on ? 2.5 : 2} /><Dot n={n} /></span></span>
          <span className={on ? '' : 'text-white/75'}>{text}</span>
        </Link>
      ))}
      {onWrite && <button type="button" onClick={onWrite} aria-label={L('نشر جديد', 'New post')} className="mt-3 grid h-14 w-14 shrink-0 place-items-center rounded-[20px] bg-apricot text-petrol active:scale-95"><Plus size={26} strokeWidth={2.6} /></button>}
      <Link to={`/u/${me.handle}`} aria-label={L('حسابي', 'My account')} aria-current={mine ? 'page' : undefined} className={`mt-auto shrink-0 rounded-full p-[3px] ${mine ? 'ring-2 ring-apricot' : ''}`}><Avatar person={me} size={46} /></Link>
    </aside>
  );
}

/** A floating dock under the thumb on a phone, the rail on a computer. */
export default function Frame({ view, arg, me, title, children }) {
  const L = useText();
  const navigate = useNavigate();
  const { main, extra } = usePlaces(view);
  const [writing, setWriting] = useState(false);
  const mine = view === 'u' && arg === me.handle;
  const tab = ({ to, on, Icon, text, n }) => (
    <Link key={to} to={to} aria-label={n ? `${text} ${n}` : text} aria-current={on ? 'page' : undefined} className={`relative flex h-12 items-center justify-center gap-2 rounded-full text-[13px] font-semibold ${on ? 'px-4' : 'w-12 text-white/80'}`}>
      {on && <motion.i layoutId="zc-dock" transition={slide} className="absolute inset-0 rounded-full bg-white/[0.18]" />}
      <span className="relative"><Icon size={22} strokeWidth={on ? 2.4 : 2} /><Dot n={on ? 0 : n} /></span>{on && <motion.span initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06, duration: 0.18 }} className="relative whitespace-nowrap">{text}</motion.span>}
    </Link>
  );
  return (
    <div dir={L.dir} className="min-h-dvh font-cairo text-foreground md:ps-[92px]">
      <Rail view={view} arg={arg} me={me} onWrite={() => setWriting(true)} />
      <header className="sticky top-0 z-[20] flex items-center gap-1 bg-background px-2 pb-2 ps-4 md:hidden" style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}>
        <h1 className="flex min-w-0 flex-1 items-center gap-2.5 text-[23px] font-bold leading-tight">{view === '' ? <><Mark size={34} second="hsl(var(--primary))" /><span dir="ltr">Zord Chat</span></> : <span className="truncate">{title}</span>}</h1>
        {extra.map(({ to, on, Icon, text, n }) => <Link key={to} to={to} aria-label={n ? `${text} ${n}` : text} aria-current={on ? 'page' : undefined} className={`${iconBtn} ${on ? 'bg-ink/[0.1]' : ''}`}><span className="relative"><Icon size={22} /><Dot n={n} /></span></Link>)}
        {mine && <Link to="/settings" aria-label={L('الإعدادات', 'Settings')} className={iconBtn}><Settings size={21} /></Link>}
      </header>
      <main className="mx-auto max-w-[960px] px-4 pb-[calc(var(--safe-bottom)+112px)] pt-2 md:px-8 md:pb-16 md:pt-8">
        <div className="mx-auto mb-5 hidden max-w-[620px] items-center md:flex"><h1 className="flex-1 text-[32px] font-bold">{view === '' ? L('المحادثات', 'Chats') : title}</h1>{mine && <Link to="/settings" aria-label={L('الإعدادات', 'Settings')} className={iconBtn}><Settings size={22} /></Link>}</div>
        <motion.div key={`${view}/${arg}`} initial={{ opacity: 0, y: 18, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1, transitionEnd: { transform: 'none' } }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>{children}</motion.div>
      </main>
      <nav aria-label={L('التنقل', 'Navigation')} className="fixed inset-x-3 z-[25] mx-auto flex max-w-[430px] items-center justify-between rounded-full bg-dock p-2 text-white shadow-[0_10px_30px_rgb(10_40_50/.28)] md:hidden" style={{ bottom: 'calc(var(--safe-bottom) + 12px)' }}>
        {tab(main[0])}{tab(main[1])}
        <button type="button" onClick={() => setWriting(true)} aria-label={L('نشر جديد', 'New post')} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-apricot text-petrol transition-transform duration-300 active:rotate-90 active:scale-90"><Plus size={24} strokeWidth={2.7} /></button>
        {tab(main[2])}
        <Link to={`/u/${me.handle}`} aria-label={L('حسابي', 'My account')} aria-current={mine ? 'page' : undefined} className="grid h-12 w-12 place-items-center"><span className={`rounded-full ${mine ? 'ring-2 ring-apricot ring-offset-2 ring-offset-dock' : ''}`}><Avatar person={me} size={32} /></span></Link>
      </nav>
      <Composer open={writing} start={view === '' ? 'story' : view === 'reels' ? 'reel' : 'post'} onClose={() => setWriting(false)} onPosted={(row) => { forgetPosts(); announce('posted', row); navigate(row.kind === 'story' ? '/' : '/feed'); }} />
    </div>
  );
}
