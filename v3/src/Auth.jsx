import { useState } from 'react';
import { supabase } from './lib/supabase.js';
import Logo from './Logo.jsx';

export default function Auth({ onDone }) {
  const [mode, setMode] = useState('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const call = mode === 'in'
      ? supabase.auth.signInWithPassword({ email, password })
      : supabase.auth.signUp({ email, password });
    const { data, error: err } = await call;
    setBusy(false);
    if (err) { setError(err.message); return; }
    if (mode === 'up' && !data.session) { setError('افتح بريدك وأكد الحساب ثم عد.'); return; }
    onDone?.();
  }

  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh', padding: 20 }}>
      <form onSubmit={submit} className="card" style={{ width: '100%', maxWidth: 380, display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'center', paddingBottom: 4 }}><Logo size={48} wordmark /></div>
        <input className="field" type="email" required placeholder="البريد" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="field" type="password" required minLength={6} placeholder="كلمة المرور" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="error">{error}</p>}
        <button className="primary" type="submit" disabled={busy}>{busy ? 'لحظة…' : mode === 'in' ? 'دخول' : 'حساب جديد'}</button>
        <button type="button" className="link" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? 'ليس عندي حساب' : 'عندي حساب'}
        </button>
      </form>
    </div>
  );
}
