import { useEffect, useRef, useState } from 'react';
import { account, captchaNeeded } from '@/api/base44Client';
import CaptchaField, { captchaConfigured } from '@/components/CaptchaField';
import GoogleIcon from '@/components/GoogleIcon';
import { field, plain, solid, useText } from '@/components/social/ui';
import { useAuth } from '@/lib/AuthContext';
import { setLang } from '@/lib/i18n';
import { ThemeButton } from '@/components/social/ui';
import { INAPP, STANDALONE } from '@/lib/social/base';
import { Download, Github } from 'lucide-react';
import Mark from './Mark';

const strong = (p) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);

/** Signing in to Zordia: the account is the e-mail and password typed here. */
export default function SignIn() {
  const L = useText();
  const { recovering, recovered, authError } = useAuth();
  // A recovery link may arrive as ?type=recovery before the auth event fires.
  const recoveryLink = typeof window !== 'undefined' && /type=recovery/.test(window.location.search + window.location.hash);
  const [mode, setMode] = useState(authError ? 'forgot' : recovering || recoveryLink ? 'new' : 'in'); // in, up, code, forgot, new
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState(authError || '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [prov, setProv] = useState({});
  // The server said no for want of a captcha answer: offer the key here, not in a menu.
  const [needCheck, setNeedCheck] = useState(() => !captchaConfigured && captchaNeeded());
  const [checkProvider, setCheckProvider] = useState('turnstile');
  const [checkKey, setCheckKey] = useState('');
  const captcha = useRef(null);
  // A link refused after the first render still needs a way out: ask for a new one.
  useEffect(() => { if (authError && mode === 'new') setMode('forgot'); }, [authError, mode]);
  useEffect(() => { let live = true; account.providers().then((v) => live && setProv(v)); return () => { live = false; }; }, []);
  const turn = (next) => { setMode(next); setError(''); setNote(''); };
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError(''); setNote('');
    if ((mode === 'up' || mode === 'new') && !strong(password)) { setError(L('كلمة المرور 8 خانات على الأقل، فيها حرف إنجليزي ورقم.', 'Use at least 8 characters with a letter and a number.')); return; }
    setBusy(true);
    try {
      let token = '';
      if (captchaConfigured && !['code', 'new'].includes(mode)) { token = await captcha.current?.execute(); if (!token) throw new Error(L('أكمل التحقق الأمني أولًا.', 'Finish the security check first.')); }
      if (mode === 'in') await account.signIn(email, password, token);
      else if (mode === 'up') { if (await account.signUp(email, password, token)) turn('code'); }
      else if (mode === 'code') await account.confirm(email, code.trim());
      else if (mode === 'new') { await account.newPassword(password); recovered(); }
      else { await account.forgot(email, token); setNote(L('أرسلنا رابط تغيير كلمة المرور إلى بريدك.', 'We sent a link to change your password.')); }
    } catch (err) {
      setError(err.message); captcha.current?.reset?.();
      if (!captchaConfigured && captchaNeeded()) setNeedCheck(true);
    } finally { setBusy(false); }
  };
  const again = () => account.sendCode(email).then(() => setNote(L('أرسلنا رمزًا جديدًا.', 'We sent a new code.')), (e) => setError(e.message));
  const link = 'min-h-11 text-[14px] font-bold text-primary';
  const box = `${field} h-[54px] !rounded-2xl`;
  const side = L.dir === 'rtl' ? 'placeholder:text-right' : '';
  const title = { in: L('أهلًا بعودتك', 'Welcome back'), up: L('حساب جديد', 'New account'), code: L('أدخل الرمز المرسل إلى بريدك', 'Enter the code we e-mailed you'), forgot: L('نسيت كلمة المرور', 'Forgot password'), new: L('كلمة مرور جديدة', 'New password') }[mode];
  const act = { in: L('دخول', 'Sign in'), up: L('إنشاء الحساب', 'Create account'), code: L('تأكيد', 'Confirm'), forgot: L('إرسال الرابط', 'Send link'), new: L('حفظ', 'Save') }[mode];
  return (
    <main dir={L.dir} className="flex min-h-dvh flex-col font-cairo text-foreground md:grid md:grid-cols-[1.1fr_1fr]">
      <section className="relative overflow-hidden px-6 pb-5 text-white md:flex md:flex-col md:justify-end md:bg-primary md:px-[5vw] md:pb-[9vh]" style={{ paddingTop: 'calc(var(--safe-top) + 26px)' }}>
        <span aria-hidden className="pointer-events-none absolute -top-28 start-1/2 h-[380px] w-[380px] -translate-x-1/2 rounded-full bg-primary/25 blur-[90px] md:hidden" />
        <Mark size={620} className="pointer-events-none absolute hidden opacity-[0.14] md:-end-40 md:block md:-top-24 md:h-[86vh] md:w-[86vh]" />
        <div className="relative flex items-center gap-3.5 md:hidden">
          <Mark size={58} />
          <div className="min-w-0">
            <h1 dir="ltr" className="text-[34px] font-black leading-none tracking-tight">Zordia</h1>
            <p className="mt-1 text-[13.5px] leading-snug text-white/65">{L('محادثات ومكالمات وقصص وريلز', 'Chats, calls, stories and reels')}</p>
          </div>
        </div>
        <h1 dir="ltr" className="relative mt-4 hidden text-[clamp(56px,6.6vw,112px)] font-black leading-none tracking-tight md:block" style={{ textAlign: L.dir === 'rtl' ? 'right' : 'left' }}>Zordia</h1>
        <p className="relative mt-3 hidden max-w-[26ch] text-[21px] leading-relaxed text-white md:block">{L('محادثات ومكالمات وقصص وريلز مع أصدقائك', 'Chats, calls, stories and reels with your friends')}</p>
        {STANDALONE && !INAPP && <a href="zord-chat.apk" download className="relative mt-4 inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-white/12 px-4 text-[13.5px] font-bold text-white ring-1 ring-inset ring-white/15 transition-colors hover:bg-white/20 md:mt-5 md:bg-white/20"><Download size={17} aria-hidden />{L('تحميل التطبيق لأندرويد', 'Download the Android app')}</a>}
      </section>
      <section className="flex flex-1 flex-col px-6 pb-8 pt-7 md:justify-center md:px-[5vw]">
        <form onSubmit={submit} className="w-full max-w-[420px] space-y-3">
          <h2 className="text-[20px] font-black">{title}</h2>
          {mode === 'code' ? <p dir="ltr" className="!mt-1 text-start text-[13.5px] text-muted-foreground">{email}</p> : mode !== 'new' && <p className="!mt-1 text-[13.5px] leading-relaxed text-muted-foreground">{L('بريدك وكلمة مرورك فقط. لا حساب آخر ولا خروج من زورديا.', 'Just your e-mail and password. No other account, and no leaving Zordia.')}</p>}
          {(mode === 'in' || mode === 'up') && <>
            {prov.google && <button type="button" onClick={() => account.google().catch((e) => setError(e.message))} className={`${plain} h-[54px] w-full !rounded-2xl`}><GoogleIcon className="h-5 w-5" />{L('المتابعة بحساب Google', 'Continue with Google')}</button>}
            {prov.github && <button type="button" onClick={() => account.github().catch((e) => setError(e.message))} className={`${plain} h-[54px] w-full !rounded-2xl`}><Github className="h-5 w-5" />{L('المتابعة بحساب GitHub', 'Continue with GitHub')}</button>}
          </>}
          {mode === 'code' && <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" autoFocus dir="ltr" aria-label={L('الرمز', 'Code')} className={`${box} text-center text-[22px] tracking-[.3em]`} />}
          {['in', 'up', 'forgot'].includes(mode) && <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" dir="ltr" placeholder={L('البريد الإلكتروني', 'E-mail')} aria-label={L('البريد الإلكتروني', 'E-mail')} className={`${box} ${side}`} />}
          {['in', 'up', 'new'].includes(mode) && <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} dir="ltr" placeholder={L('كلمة المرور', 'Password')} aria-label={L('كلمة المرور', 'Password')} className={`${box} ${side}`} />}
          {captchaConfigured && !['code', 'new'].includes(mode) && <CaptchaField ref={captcha} />}
          {needCheck && !captchaConfigured && !['code', 'new'].includes(mode) && (
            <div className="space-y-2.5 rounded-2xl bg-ink/[0.05] p-3 ring-1 ring-inset ring-line">
              <p className="text-[13px] font-bold">{L('الخادم يطلب تحققًا أمنيًا للدخول بالبريد', 'The server wants a security check for e-mail sign-in')}</p>
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                {L('هذا منع بوتات مفعّل في الخادم، فلا يمكن تجاوزه من التطبيق. الدخول بـGoogle أو GitHub لا يمرّ به:',
                  'That is bot protection on the server, so the app cannot bypass it. Google and GitHub sign-in do not go through it:')}
              </p>
              {prov.google && (
                <button type="button" onClick={() => account.google().catch((e) => setError(e.message))} className={`${solid} flex h-[50px] w-full items-center justify-center gap-2 !rounded-xl text-[14px]`}>
                  <GoogleIcon className="h-5 w-5" />{L('المتابعة بحساب Google', 'Continue with Google')}
                </button>
              )}
              {prov.github && (
                <button type="button" onClick={() => account.github().catch((e) => setError(e.message))} className={`${plain} flex h-[50px] w-full items-center justify-center gap-2 !rounded-xl text-[14px]`}>
                  <Github className="h-5 w-5" />{L('المتابعة بحساب GitHub', 'Continue with GitHub')}
                </button>
              )}
              <details className="pt-1">
                <summary className="min-h-9 cursor-pointer text-[12.5px] font-bold text-muted-foreground">{L('أو أضف مفتاح التحقق للدخول بالبريد', 'Or add the check key to use e-mail')}</summary>
                <div className="mt-2 space-y-2">
                  <div className="flex gap-2">
                    <select value={checkProvider} onChange={(e) => setCheckProvider(e.target.value)} aria-label={L('نوع التحقق', 'Check type')} className={`${field} h-11`}>
                      <option value="turnstile">Turnstile</option>
                      <option value="hcaptcha">hCaptcha</option>
                    </select>
                    <input value={checkKey} onChange={(e) => setCheckKey(e.target.value)} dir="ltr" placeholder="0x4AAAAAAA…" aria-label={L('مفتاح الموقع', 'Site key')} className={`${field} h-11 min-w-0 flex-1`} />
                  </div>
                  <button type="button" onClick={() => { if (account.captchaKey(checkKey.trim(), checkProvider)) location.reload(); }} disabled={!checkKey.trim()} className={`${plain} h-11 w-full !rounded-xl text-[13px]`}>
                    {L('احفظ وأعد المحاولة', 'Save and try again')}
                  </button>
                </div>
              </details>
            </div>
          )}
          {error && <p role="alert" className="text-[13.5px] font-semibold text-danger">{error}</p>}
          {note && <p role="status" className="text-[13.5px] font-semibold">{note}</p>}
          <button type="submit" disabled={busy} className={`${solid} h-[54px] w-full !rounded-2xl text-[15px]`}>{busy ? L('لحظة…', 'One moment…') : act}</button>
          {mode !== 'new' && <div className="flex flex-wrap items-center justify-between gap-x-4">
            {mode === 'in' ? <><button type="button" className={link} onClick={() => turn('up')}>{L('إنشاء حساب جديد', 'Create an account')}</button><button type="button" className={link} onClick={() => turn('forgot')}>{L('نسيت كلمة المرور؟', 'Forgot password?')}</button></>
              : <button type="button" className={link} onClick={() => turn('in')}>{L('لدي حساب', 'I have an account')}</button>}
            {mode === 'code' && <button type="button" className={link} onClick={again}>{L('إرسال رمز جديد', 'Send a new code')}</button>}
          </div>}
        </form>
        <div className="mt-4 flex items-center gap-4 self-start">
          <button type="button" lang={L.lang === 'en' ? 'ar' : 'en'} onClick={() => setLang(L.lang === 'en' ? 'ar' : 'en')} className="min-h-11 text-[13.5px] text-muted-foreground">{L.lang === 'en' ? 'العربية' : 'English'}</button>
          <ThemeButton className="grid h-11 w-11 place-items-center rounded-full text-muted-foreground hover:bg-ink/[0.07]" />
        </div>
      </section>
    </main>
  );
}
