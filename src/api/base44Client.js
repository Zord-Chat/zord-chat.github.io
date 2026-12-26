// The account side. Members, chats and files live in the same database My Zord
// uses, which is what keeps the two in step. The file keeps the name the
// shared pages import.
import { createClient } from '@supabase/supabase-js';

const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });

const SAID = {
  'Invalid login credentials': ['البريد أو كلمة المرور غير صحيحة', 'Wrong e-mail or password'],
  'User already registered': ['هذا البريد مسجّل من قبل', 'This e-mail already has an account'],
  'Email not confirmed': ['لم تؤكّد بريدك بعد', 'Confirm your e-mail first'],
  'Token has expired or is invalid': ['الرمز غير صحيح أو انتهى', 'The code is wrong or has expired'],
  'New password should be different from the old password.': ['كلمة المرور الجديدة مثل القديمة', 'The new password matches the old one'],
  'Password should be at least 6 characters.': ['كلمة المرور قصيرة جدًا', 'That password is too short'],
  'User not found': ['لا يوجد حساب بهذا البريد', 'No account uses this e-mail'],
  'Email rate limit exceeded': ['أرسلنا رسائل كثيرة، انتظر قليلًا', 'Too many e-mails, wait a moment'],
  'over_email_send_rate_limit': ['أرسلنا رسائل كثيرة، انتظر قليلًا', 'Too many e-mails, wait a moment'],
  'redirect_uri_mismatch': ['عنوان العودة غير مسجّل في الإعدادات', 'The return address is not registered'],
  'Provider is not enabled': ['هذه الطريقة غير مفعّلة في الخادم', 'That sign-in method is off on the server'],
};

/** Supabase refuses sign-up, sign-in and reset e-mails while bot protection is on and no
    captcha answer travels with the request. Say so, and say what to do about it. */
const CAPTCHA = ['الحماية من البوتات مفعّلة في Supabase، وتحتاج مفتاح تحقق (Turnstile أو hCaptcha) في هذا البناء. '
  + 'أضف المفتاح من إعدادات التطبيق، أو أوقف الحماية من لوحة Supabase، أو ادخل بحساب Google أو GitHub.',
'Bot protection is on in Supabase and this build carries no captcha key. Add one in the app settings, turn the protection off in the Supabase dashboard, or sign in with Google or GitHub.'];
function check({ data, error }) {
  if (!error) return data;
  const text = `${error.message || ''} ${error.code || ''} ${error.error_code || ''}`;
  // The server refuses e-mail sign-in while bot protection is on and no answer travels
  // with the request. Remember it, so the next render can offer the key field itself.
  const botCheck = /captcha/i.test(text);
  if (botCheck) { try { localStorage.zordCaptchaNeeded = '1'; } catch { /* ignore */ } }
  const said = SAID[error.message] || SAID[error.error_code]
    || (botCheck ? CAPTCHA
      : /fetch|network|failed to fetch/i.test(text) ? ['تعذّر الاتصال، تحقق من الإنترنت', 'Could not connect, check your internet']
        : [error.message, error.message]);
  const [ar, en] = said;
  throw Object.assign(new Error(document.documentElement.lang === 'en' ? en : ar), { code: error.code || error.error_code });
}
/* Google and e-mail links come back to the address they started from: the mirror the
   reader is on, or the copy inside the APK. Supabase checks that address against the
   project's allow list; when it refuses, it falls back to the site address, and My Zord
   hands the code straight back here without starting itself. */
const back = () => new URL(import.meta.env.BASE_URL, window.location.href).href;

/** True once the server has refused a request because no captcha answer came with it. */
export const captchaNeeded = () => {
  try { return localStorage.zordCaptchaNeeded === '1'; } catch { return false; }
};

export const account = {
  async me() {
    const user = (await supabase.auth.getSession()).data.session?.user;
    if (!user) return null;
    const { data } = await supabase.from('profiles').select('full_name, profile_image').eq('id', user.id).maybeSingle().then((r) => r, () => ({}));
    return { id: user.id, email: user.email, full_name: data?.full_name || user.user_metadata?.full_name || '', profile_image: data?.profile_image || null };
  },
  signIn: async (email, password, captchaToken) => check(await supabase.auth.signInWithPassword({ email: email.trim(), password, options: captchaToken ? { captchaToken } : undefined })),
  /** Resolves to true when a code was e-mailed and must be entered first. */
  signUp: async (email, password, captchaToken) => !check(await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: back(), ...(captchaToken ? { captchaToken } : {}) } })).session,
  confirm: async (email, token) => check(await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'signup' })),
  sendCode: async (email) => check(await supabase.auth.resend({ type: 'signup', email: email.trim() })),
  forgot: async (email, captchaToken) => check(await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: back(), ...(captchaToken ? { captchaToken } : {}) })),
  newPassword: async (password) => check(await supabase.auth.updateUser({ password })),
  google: async () => check(await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back() } })),
  github: async () => check(await supabase.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: back() } })),
  providers: () => fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } })
    .then((r) => r.json()).then((s) => s.external || {}, () => ({})),
  hasGoogle: () => fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } }).then((r) => r.json()).then((s) => !!s.external?.google, () => false),
  /** A key the captcha field can pick up at run time, for builds without one baked in. */
  captchaKey: (siteKey, provider = 'turnstile') => {
    try {
      if (siteKey) { localStorage.setItem('zord_captcha', JSON.stringify({ siteKey, provider })); localStorage.removeItem('zordCaptchaNeeded'); }
      else localStorage.removeItem('zord_captcha');
      return true;
    } catch { return false; }
  },
  async logout() {
    // This device must stop getting this account's notifications; that needs the session.
    const quiet = import('@/lib/social/push').then((m) => m.disablePush()).catch(() => {});
    await Promise.race([quiet, new Promise((r) => { setTimeout(r, 2500); })]);
    const id = (await supabase.auth.getSession()).data.session?.user?.id;
    try { if (id) Object.keys(localStorage).filter((k) => k.includes(id)).forEach((k) => localStorage.removeItem(k)); } catch { /* blocked */ }
    await supabase.auth.signOut({ scope: 'local' });
  },
};
export const base44 = { auth: { logout: account.logout } };
