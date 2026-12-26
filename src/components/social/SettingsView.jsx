import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as api from '@/lib/social/api';
import { forgetMine, patchMine, useMine } from '@/lib/social/me';
import { APP, STANDALONE, net } from '@/lib/social/base';
import { account, base44 } from '@/api/base44Client';
import { useLang } from '@/lib/i18n';
import { setTheme, useTheme } from '@/lib/theme';
import { fileSize } from '@/lib/social/format';
import { disablePush, enablePush, pushOn, pushSupported } from '@/lib/social/push';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useAuth } from '@/lib/AuthContext';
import { isSiteManager } from '@/lib/adminAccess';
import { forgetMessages } from './Chat';
import { forgetChats } from './Chats';
import { forgetPosts } from './Posts';
import { Avatar, Busy, Empty, Group, PersonRow, Sheet, field, plain, say, solid, useText, useTry } from './ui';

/** `extra` holds the host app's own settings, such as its look. */
export default function SettingsView({ extra }) {
  const L = useText();
  const me = useMine();
  const { user } = useAuth();
  const { setLang } = useLang();
  const navigate = useNavigate();
  const [run, busy] = useTry();
  const theme = useTheme();
  const [name, setName] = useState(me.display_name);
  const [bio, setBio] = useState(me.bio);
  const [push, setPush] = useState(pushOn);
  const [capProvider, setCapProvider] = useState(() => { try { return JSON.parse(localStorage.getItem('zord_captcha') || '{}')?.provider || 'turnstile'; } catch { return 'turnstile'; } });
  const [capKey, setCapKey] = useState(() => { try { return JSON.parse(localStorage.getItem('zord_captcha') || '{}')?.siteKey || ''; } catch { return ''; } });
  const [store, setStore] = useState(null);
  const [blocked, setBlocked] = useState(null);
  const [reports, setReports] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const { me: staff } = useAdminAccess(true);
  const manager = isSiteManager(staff);
  const s = me.settings || {};
  const swept = useRef(false);
  const picker = useRef(null);
  useEffect(() => { if (!swept.current) { swept.current = true; api.sweepFiles().then(setStore, () => {}); } }, []);
  const profile = (patch, done) => run(async () => { patchMine(await api.saveProfile(me.user_id, patch)); if (done) say(done); });
  const setting = (patch) => { const before = s; patchMine({ settings: { ...s, ...patch } }); api.saveSettings(me.user_id, patch).then((x) => patchMine({ settings: x }), () => { patchMine({ settings: before }); say(L('تعذّر الحفظ', 'Could not save')); }); };
  const photo = /^https:\/\//.test(user?.profile_image || '') ? user.profile_image : null;
  const changed = name.trim() && (name.trim() !== me.display_name || bio.trim() !== me.bio);
  return (
    <div className="mx-auto max-w-[620px] space-y-8">
      <section className="space-y-3">
        <div className="flex items-center gap-4"><Avatar person={me} size={68} /><div className="min-w-0 flex-1"><p className="text-[15px] font-black"><bdi dir="ltr">@{me.handle}</bdi></p><input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) run(async () => { const url = await api.uploadAvatar(me.user_id, await square(f)); patchMine(await api.saveProfile(me.user_id, { avatar_url: url })); say(L('حُدّثت الصورة', 'Picture updated')); }); }} /><button type="button" className="min-h-9 me-4 text-[13px] font-bold text-primary" onClick={() => picker.current.click()}>{L('اختيار صورة', 'Choose a picture')}</button>{photo && photo !== me.avatar_url && <button type="button" className="min-h-9 text-[13px] font-bold text-primary" onClick={() => profile({ avatar_url: photo }, L('حُدّثت الصورة', 'Picture updated'))}>{L('استخدام صورة حسابي', 'Use my account picture')}</button>}</div></div>
        <label className="block"><span className="mb-1.5 block text-[13px] font-bold">{L('الاسم الظاهر', 'Display name')}</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} dir="auto" className={`${field} h-12`} /></label>
        <label className="block"><span className="mb-1.5 block text-[13px] font-bold">{L('نبذة', 'Bio')}</span><textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} rows={2} dir="auto" className={`${field} resize-none py-3`} /></label>
        <button type="button" disabled={!changed || busy} className={solid} onClick={() => profile({ display_name: name.trim(), bio: bio.trim() }, L('حُفظ', 'Saved'))}>{L('حفظ', 'Save')}</button>
      </section>
      <Group title={L('المظهر', 'Appearance')}>
        <Choice title={L('الوضع', 'Theme')} value={theme} onChange={setTheme}
          options={[['system', L('حسب الجهاز', 'Match device')], ['dark', L('داكن', 'Dark')], ['light', L('فاتح', 'Light')]]}
          note={L('يُحفظ على هذا الجهاز ويتبع إعداد الجهاز إن اخترت ذلك', 'Kept on this device, and follows the device when you ask it to')} />
      </Group>
      <Group title={L('الخصوصية', 'Privacy')}>
        <Switch on={me.is_private} onChange={(v) => profile({ is_private: v })} title={L('حساب خاص', 'Private account')} note={L('يرى منشوراتك من تقبل متابعته فقط', 'Only followers you accept see your posts')} />
        <Choice title={L('من يراسلني', 'Who can message me')} value={s.dm_from} onChange={(v) => setting({ dm_from: v })} options={[['everyone', L('الجميع', 'Everyone')], ['friends', L('الأصدقاء', 'Friends')], ['none', L('لا أحد', 'Nobody')]]} note={L('من ليس صديقك يرسل طلبًا واحدًا أولًا', 'People who are not friends send one request first')} />
        <Switch on={s.calls} onChange={(v) => setting({ calls: v })} title={L('استقبال المكالمات', 'Receive calls')} note={L('من الأصدقاء فقط. المكالمة تنتقل مباشرة بين الجهازين، فقد يُعرف عنوان شبكتك.', 'From friends only. Calls go straight between devices, so your network address may be visible.')} />
        <Switch on={s.show_online} onChange={(v) => setting({ show_online: v })} title={L('إظهار أني متصل', 'Show when I am online')} note={L('للأصدقاء فقط', 'To friends only')} />
        <Switch on={s.show_read} onChange={(v) => setting({ show_read: v })} title={L('إظهار أني قرأت الرسائل', 'Show when I have read messages')} />
      </Group>
      <Group title={L('الإشعارات', 'Notifications')}>
        {pushSupported() ? <Switch on={push} onChange={(v) => run(async () => { await (v ? enablePush() : disablePush()); setPush(v); })} title={L('إشعارات والموقع مغلق', 'Notify me when the site is closed')} note={L('تذكر المرسل ونوع الرسالة، ولا تعرض نصها', 'They say who and what, never the message text')} />
          : <p className="py-3 text-[13.5px] leading-relaxed text-muted-foreground">{L('متصفحك لا يدعمها هنا. على الآيفون أضف الموقع إلى الشاشة الرئيسية ثم افتحه منها.', 'Not available in this browser. On iPhone, add the site to your Home Screen and open it from there.')}</p>}
      </Group>
      <Group title={STANDALONE ? L('التطبيق', 'App') : APP.name}>
        <div className="flex flex-wrap gap-2 py-3">
          {STANDALONE ? <>
            <button type="button" className={plain} lang={L.lang === 'en' ? 'ar' : 'en'} onClick={() => setLang(L.lang === 'en' ? 'ar' : 'en')}>{L.lang === 'en' ? 'العربية' : 'English'}</button>
            <button type="button" className={plain} onClick={() => run(async () => { await base44.auth.logout(); window.location.replace(import.meta.env.BASE_URL); })}>{L('تسجيل الخروج', 'Sign out')}</button>
          </> : <><p className="w-full text-[13.5px] leading-relaxed text-muted-foreground">{L('التطبيق المستقل، بنفس حسابك ومحادثاتك. يمكنك تثبيته وحده على جهازك.', 'The full app, with the same account and chats. You can install it on its own.')}</p><a href={APP.href} className={plain}>{L(`فتح ${APP.name}`, `Open ${APP.name}`)}</a></>}
        </div>
      </Group>
      {extra}
      {store && <Group title={L('مساحتك', 'Your space')}>
        <div className="py-3"><div className="h-2 overflow-hidden rounded-full bg-ink/[0.12]"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (store.used / store.limit) * 100)}%` }} /></div><p className="mt-2 text-[13px] text-muted-foreground">{L(`${fileSize(store.used)} من ${fileSize(store.limit)}. احذف منشورات أو رسائل فيها ملفات لتوفير مساحة.`, `${fileSize(store.used)} of ${fileSize(store.limit)}. Delete posts or messages with files to free space.`)}</p></div>
      </Group>}
      <Group title={L('التحقق الأمني', 'Security check')}>
        <div className="space-y-2 py-3">
          <p className="text-[13.5px] leading-relaxed text-muted-foreground">{L('إن طلب الخادم تحققًا أمنيًا عند الدخول أو إنشاء الحساب، ضع هنا مفتاح الموقع العام (Site key) الخاص بالتطبيق. يبقى على هذا الجهاز، ويُطبَّق بعد إعادة التحميل.', 'If the server asks for a security check when you sign in or sign up, put the app\'s public site key here. It stays on this device and applies after a reload.')}</p>
          <div className="flex gap-2">
            <select value={capProvider} onChange={(e) => setCapProvider(e.target.value)} aria-label={L('نوع التحقق', 'Check type')} className={`${field} h-11`}><option value="turnstile">Turnstile</option><option value="hcaptcha">hCaptcha</option></select>
            <input value={capKey} onChange={(e) => setCapKey(e.target.value)} dir="ltr" placeholder="0x4AAAAAAA…" aria-label={L('مفتاح الموقع', 'Site key')} className={`${field} h-11 min-w-0 flex-1`} />
          </div>
          <button type="button" className={plain} onClick={() => run(async () => { const key = capKey.trim(); if (key) localStorage.setItem('zord_captcha', JSON.stringify({ provider: capProvider, siteKey: key })); else localStorage.removeItem('zord_captcha'); say(L('حُفظ. أعد تحميل الصفحة ليُطبَّق.', 'Saved. Reload the page to apply it.')); })}>{L('حفظ المفتاح', 'Save the key')}</button>
        </div>
      </Group>
      <Group title={L('كلمة المرور', 'Password')}>
        <div className="space-y-2 py-3">
          <p className="text-[13.5px] leading-relaxed text-muted-foreground">{L('غيّر كلمة المرور من هنا، دون بريد ودون رمز. تُحفظ لحسابك في زورديا فورًا.', 'Change your password here, with no e-mail and no code. It applies to your Zordia account at once.')}</p>
          {user ? <>
            <input type="password" value={pw1} onChange={(e) => setPw1(e.target.value)} autoComplete="new-password" dir="ltr" placeholder={L('كلمة المرور الجديدة', 'New password')} aria-label={L('كلمة المرور الجديدة', 'New password')} className={`${field} h-12 w-full`} />
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" dir="ltr" placeholder={L('أعد كتابتها', 'Type it again')} aria-label={L('أعد كتابة كلمة المرور', 'Type the password again')} className={`${field} h-12 w-full`} />
            <button type="button" disabled={busy || !pw1 || !pw2} className={solid} onClick={() => run(async () => {
              if (pw1.length < 8 || !/[A-Za-z]/.test(pw1) || !/\d/.test(pw1)) throw new Error(L('كلمة المرور 8 خانات على الأقل، فيها حرف إنجليزي ورقم.', 'Use at least 8 characters with a letter and a number.'));
              if (pw1 !== pw2) throw new Error(L('الكلمتان غير متطابقتين', 'The two passwords differ'));
              await account.newPassword(pw1);
              setPw1(''); setPw2('');
              say(L('حُفظت كلمة المرور', 'Password saved'));
            })}>{busy ? L('لحظة…', 'One moment…') : L('حفظ كلمة المرور', 'Save password')}</button>
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">{L('إن دخلت بحساب Google، فالحفظ هنا يمنحك كلمة مرور تدخل بها أيضًا بالبريد.', 'If you signed in with Google, saving here gives you a password you can also use with your e-mail.')}</p>
          </> : <p className="text-[13.5px] text-muted-foreground">{L('ادخل أولًا لتغيير كلمة المرور.', 'Sign in first to change your password.')}</p>}
        </div>
      </Group>
      <Group title={L('الحساب', 'Account')}>
        <p className="py-3 text-[13.5px] leading-relaxed text-muted-foreground">{L('المحادثات محفوظة على خادم الموقع ولا يراها أي عضو غيركما، لكنها ليست مشفّرة من طرف إلى طرف. المكالمات مشفّرة ولا نسجّلها.', 'Chats are kept on the site’s server and no other member can see them, but they are not end-to-end encrypted. Calls are encrypted and never recorded.')}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" className={plain} onClick={() => run(async () => setBlocked(await api.blocked()))}>{L('الحسابات المحظورة', 'Blocked accounts')}</button>
          {manager && <button type="button" className={plain} onClick={() => run(async () => setReports(await api.openReports()))}>{L('بلاغات الأعضاء', 'Member reports')}</button>}
          <button type="button" className={`${plain} text-danger`} onClick={() => setLeaving(true)}>{L(`حذف حساب ${net(L)}`, `Delete ${net(L)} account`)}</button>
        </div>
      </Group>
      <Sheet open={!!blocked} onClose={() => setBlocked(null)} title={L('الحسابات المحظورة', 'Blocked accounts')}>
        <div className="overflow-y-auto px-5 pb-5">{!blocked?.length ? <Empty title={L('لم تحظر أحدًا', 'You have not blocked anyone')} /> : blocked.map((p) => <PersonRow key={p.user_id} person={p} onOpen={() => setBlocked(null)}><button type="button" className={plain} onClick={() => run(async () => { await api.unblock(me.user_id, p.user_id); setBlocked((b) => b.filter((x) => x !== p)); })}>{L('إلغاء الحظر', 'Unblock')}</button></PersonRow>)}</div>
      </Sheet>
      <Sheet open={!!reports} onClose={() => setReports(null)} title={L('بلاغات الأعضاء', 'Member reports')} tall>
        <div className="space-y-3 overflow-y-auto px-5 pb-5">{!reports ? <Busy /> : !reports.length ? <Empty title={L('لا بلاغات مفتوحة', 'No open reports')} /> : reports.map((r) => (
          <article key={r.id} className="rounded-2xl bg-ink/[0.05] p-3">
            <PersonRow person={r.target} onOpen={() => setReports(null)} />
            <p className="text-[13.5px]"><b>{{ spam: L('إزعاج', 'Spam'), abuse: L('إساءة', 'Abuse'), sexual: L('محتوى جنسي', 'Sexual content'), minor: L('خطر على قاصر', 'A minor is at risk') }[r.reason] || L('سبب آخر', 'Other')}</b> · {{ user: L('حساب', 'Account'), post: L('منشور', 'Post'), comment: L('تعليق', 'Comment'), message: L('رسالة', 'Message') }[r.kind]}</p>
            {r.details && <p dir="auto" className="mt-1 text-[13.5px]">{r.details}</p>}
            <Snapshot data={r.snapshot} />
            <div className="mt-2 flex gap-2">{r.kind !== 'user' && <button type="button" className={solid} onClick={() => run(async () => { await api.moderate(r.id, true); setReports((x) => x.filter((y) => y.item_id !== r.item_id)); })}>{L('حذف المحتوى', 'Remove content')}</button>}<button type="button" className={plain} onClick={() => run(async () => { await api.moderate(r.id, false); setReports((x) => x.filter((y) => y !== r)); })}>{L('تجاهل', 'Dismiss')}</button></div>
          </article>))}</div>
      </Sheet>
      <Sheet open={leaving} onClose={() => setLeaving(false)} title={L(`حذف حساب ${net(L)}؟`, `Delete your ${net(L)} account?`)}>
        <div className="space-y-4 px-5 pb-5"><p className="text-[14px] leading-relaxed text-muted-foreground">{L('تُحذف منشوراتك ومحادثاتك وملفاتك ومتابعوك نهائيًا.', 'Your posts, chats, files and followers are removed for good.')}</p>
          <button type="button" disabled={busy} className={`${solid} w-full`} onClick={() => run(async () => { await disablePush().catch(() => {}); await api.leave(me.user_id); forgetMessages(); forgetChats(); forgetPosts(); forgetMine(); navigate('/', { replace: true }); say(L(`حُذف حساب ${net(L)}`, `${net(L)} account deleted`)); })}>{busy ? L('جارٍ الحذف…', 'Deleting…') : L('حذف نهائي', 'Delete for good')}</button></div>
      </Sheet>
    </div>
  );
}
/** The middle of a picture as a small square. */
async function square(file) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('bad_media'); });
  const side = Math.min(img.width, img.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: 384, height: 384 });
  canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 384, 384);
  return new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp', 0.86); });
}
function Snapshot({ data }) {
  const text = data?.body;
  return text ? <blockquote dir="auto" className="mt-2 border-s-2 border-ink/25 ps-3 text-start text-[13.5px] text-muted-foreground">{text}</blockquote> : null;
}
function Switch({ on, onChange, title, note }) {
  return <button type="button" role="switch" aria-checked={!!on} onClick={() => onChange(!on)} className="flex min-h-[60px] w-full items-center gap-4 py-3 text-start"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-bold">{title}</span>{note && <span className="block text-[12.5px] leading-relaxed text-muted-foreground">{note}</span>}</span>
    <span aria-hidden="true" className={`flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[3px] transition-colors ${on ? 'justify-end bg-primary' : 'justify-start bg-ink/[0.2]'}`}><span className="h-6 w-6 rounded-full bg-white" /></span></button>;
}
export function Choice({ title, note, value, onChange, options }) {
  return <div className="py-3"><p className="text-[14.5px] font-bold">{title}</p>{note && <p className="text-[12.5px] text-muted-foreground">{note}</p>}<div role="radiogroup" aria-label={title} className="mt-2 flex rounded-xl bg-ink/[0.07] p-1">{options.map(([id, text]) => <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)} className={`h-10 flex-1 rounded-lg text-[13px] font-black ${value === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{text}</button>)}</div></div>;
}
