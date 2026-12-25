// The account side. Members, chats and files live in the same database My Zord
// uses, which is what keeps the two in step. The file keeps the name the
// shared pages import.
import { createClient } from '@supabase/supabase-js';
import brand from '@/lib/social/brand.json';
import { INAPP } from '@/lib/social/base';

const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });

const SAID = {
  'Invalid login credentials': ['البريد أو كلمة المرور غير صحيحة', 'Wrong e-mail or password'],
  'User already registered': ['هذا البريد مسجّل من قبل', 'This e-mail already has an account'],
  'Email not confirmed': ['لم تؤكّد بريدك بعد', 'Confirm your e-mail first'],
  'Token has expired or is invalid': ['الرمز غير صحيح أو انتهى', 'The code is wrong or has expired'],
};
function check({ data, error }) {
  if (!error) return data;
  const [ar, en] = SAID[error.message] || (/captcha/i.test(error.message) ? ['لم يكتمل التحقق الأمني، أعد المحاولة', 'The security check did not finish, try again'] : /fetch|network/i.test(error.message) ? ['تعذّر الاتصال، تحقق من الإنترنت', 'Could not connect, check your internet'] : [error.message, error.message]);
  throw Object.assign(new Error(document.documentElement.lang === 'en' ? en : ar), { code: error.code });
}
/* Google and e-mail links come back through My Zord's /zordchat/, which the
   server already trusts and which passes on nothing but a one-time code. Only
   the browser that asked holds the other half of that code. */
// Inside the APK the site is served locally, so the sign-in round trip must come back there.
const back = () => (window.location.protocol === 'https:' && !INAPP ? `${brand.home}/zordchat/` : window.location.origin + import.meta.env.BASE_URL);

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
  hasGoogle: () => fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } }).then((r) => r.json()).then((s) => !!s.external?.google, () => false),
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
