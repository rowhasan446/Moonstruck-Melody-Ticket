'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api('/api/admin/session', 'POST', { password: new FormData(e.target).get('password') }); router.refresh(); }
    catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <main className="adm login">
      <form onSubmit={submit}>
        <img src="/art/logo.webp" width="120" height="131" alt="Guru Greeho" />
        <h1>Moonstruck Melody admin</h1>
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
        {error && <p className="err" role="alert">{error}</p>}
        <button className="b main" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
