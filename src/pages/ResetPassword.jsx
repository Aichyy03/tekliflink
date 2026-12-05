import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { updatePassword } from '../lib/auth.js';
import { LogoMark } from '../components/Icons.jsx';

/** E-postadaki sıfırlama linki buraya döner; Supabase linkteki kodla geçici oturum açar. */
export default function ResetPassword() {
  const { user, authReady, notify } = useApp();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    if (password.length < 8) return setError('Şifre en az 8 karakter olmalı.');
    setBusy(true);
    setError('');
    try {
      await updatePassword(password);
      notify('Şifreniz güncellendi.');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-12">
      <LogoMark width={28} height={28} />
      {!authReady ? (
        <p className="mt-6 text-sm text-muted" aria-busy="true">
          Link doğrulanıyor…
        </p>
      ) : !user ? (
        <>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">Link geçersiz ya da süresi dolmuş</h1>
          <p className="mt-2 text-sm text-muted">Şifre sıfırlama linkleri bir kez ve kısa süre için geçerlidir. Yeni bir link isteyin.</p>
          <Link to="/giris" className="btn btn-secondary mt-8 self-start">
            Giriş ekranına dön
          </Link>
        </>
      ) : (
        <>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">Yeni şifre belirleyin</h1>
          <p className="mt-2 text-sm text-muted">{user.email}</p>
          <form className="mt-8 space-y-4" onSubmit={onSubmit} noValidate>
            <div>
              <label htmlFor="new-password" className="field-label">
                Yeni şifre
              </label>
              <input
                id="new-password"
                type="password"
                className="field"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                autoFocus
                aria-describedby="new-pw-hint"
              />
              <p id="new-pw-hint" className="mt-1.5 text-xs text-muted">
                En az 8 karakter.
              </p>
            </div>
            {error && (
              <p className="rounded-md border border-danger/20 bg-red-50 px-3 py-2 text-sm text-danger" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>
              Şifreyi kaydet
            </button>
          </form>
        </>
      )}
    </div>
  );
}
