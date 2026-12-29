import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { sendPasswordReset, signIn, signUp } from '../lib/auth.js';
import { todayISO } from '../lib/quote.js';
import QuotePaper from '../components/QuotePaper.jsx';
import { LogoMark } from '../components/Icons.jsx';

const SAMPLE = {
  number: 'TL-2026-0042',
  issuerName: 'Atölye Kare Tasarım',
  issuerContact: 'merhaba@atolyekare.com',
  clientName: 'Demir Lojistik A.Ş.',
  title: 'Kurumsal web sitesi yenileme',
  createdAt: new Date().toISOString(),
  validUntil: todayISO(14),
  items: [
    { id: 'a', description: 'Arayüz tasarımı (8 sayfa)', quantity: 1, unitPrice: 24000, vatRate: 20 },
    { id: 'b', description: 'Aylık bakım', quantity: 6, unit: 'ay', unitPrice: 1500, vatRate: 20 },
  ],
  terms: '',
  status: 'approved',
  approvedAt: new Date().toISOString(),
  approvedBy: 'Ayşe Demir',
};

const COPY = {
  login: { title: 'Hesabınıza giriş yapın', submit: 'Giriş yap' },
  signup: { title: 'Ücretsiz hesap oluşturun', submit: 'Hesap oluştur' },
  forgot: { title: 'Şifrenizi sıfırlayın', submit: 'Sıfırlama linki gönder' },
};

export default function Login() {
  const { user, authReady } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from || '/';
  const [mode, setMode] = useState(location.pathname === '/kayit' ? 'signup' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState(null); // { email, kind: 'confirm' | 'reset' }
  const [busy, setBusy] = useState(false);

  useEffect(() => setError(''), [mode]);

  if (authReady && user) return <Navigate to={from} replace />;

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Geçerli bir e-posta adresi girin.');
    if (mode !== 'forgot' && password.length < (mode === 'signup' ? 8 : 1)) {
      return setError(mode === 'signup' ? 'Şifre en az 8 karakter olmalı.' : 'Şifrenizi girin.');
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
        navigate(from, { replace: true });
      } else if (mode === 'signup') {
        const { needsConfirmation } = await signUp(email, password);
        if (needsConfirmation) setSentTo({ email: email.trim(), kind: 'confirm' });
        else navigate('/', { replace: true });
      } else {
        await sendPasswordReset(email);
        setSentTo({ email: email.trim(), kind: 'reset' });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex flex-col px-6 py-8 sm:px-10">
        <div className="flex items-center gap-2 font-semibold tracking-tight">
          <LogoMark />
          TeklifLink
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          {sentTo ? (
            <section aria-live="polite">
              <h1 className="text-2xl font-semibold tracking-tight">E-postanızı kontrol edin</h1>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                {sentTo.kind === 'confirm' ? (
                  <>
                    <span className="font-medium text-ink">{sentTo.email}</span> adresine bir doğrulama linki gönderdik. Linke tıkladığınızda hesabınız açılır ve tekliflerinize yönlendirilirsiniz.
                  </>
                ) : (
                  <>
                    <span className="font-medium text-ink">{sentTo.email}</span> adresine kayıtlı bir hesap varsa şifre sıfırlama linki gönderdik.
                  </>
                )}
              </p>
              <p className="mt-3 text-sm text-muted">E-posta birkaç dakika içinde gelmezse gereksiz klasörüne bakın.</p>
              <button
                type="button"
                className="btn btn-secondary mt-8"
                onClick={() => {
                  setSentTo(null);
                  setMode('login');
                  setPassword('');
                }}
              >
                Giriş ekranına dön
              </button>
            </section>
          ) : (
            <>
              <h1 className="text-2xl font-semibold tracking-tight">{COPY[mode].title}</h1>
              <p className="mt-2 text-sm text-muted">
                {mode === 'forgot'
                  ? 'Hesabınızın e-posta adresini yazın, yeni şifre belirlemeniz için bir link gönderelim.'
                  : 'Teklifinizi hazırlayın, link olarak gönderin, müşteriniz tek tıkla onaylasın.'}
              </p>

              {mode !== 'forgot' && (
                <div className="mt-8 grid grid-cols-2 rounded-lg border border-line bg-white p-1" role="tablist" aria-label="Giriş türü">
                  {[
                    ['login', 'Giriş yap'],
                    ['signup', 'Kayıt ol'],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={mode === key}
                      onClick={() => setMode(key)}
                      className={`rounded-md py-1.5 text-sm font-medium transition-colors ${mode === key ? 'bg-ink text-white' : 'text-ink-soft hover:text-ink'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
                <div>
                  <label htmlFor="email" className="field-label">
                    E-posta
                  </label>
                  <input
                    id="email"
                    type="email"
                    className="field"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    inputMode="email"
                    autoFocus
                  />
                </div>
                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-baseline justify-between">
                      <label htmlFor="password" className="field-label">
                        Şifre
                      </label>
                      {mode === 'login' && (
                        <button type="button" className="text-xs text-muted underline-offset-4 hover:text-ink hover:underline" onClick={() => setMode('forgot')}>
                          Şifremi unuttum
                        </button>
                      )}
                    </div>
                    <input
                      id="password"
                      type="password"
                      className="field"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      aria-describedby={mode === 'signup' ? 'pw-hint' : undefined}
                    />
                    {mode === 'signup' && (
                      <p id="pw-hint" className="mt-1.5 text-xs text-muted">
                        En az 8 karakter.
                      </p>
                    )}
                  </div>
                )}

                {error && (
                  <p className="rounded-md border border-danger/20 bg-red-50 px-3 py-2 text-sm text-danger" role="alert">
                    {error}
                  </p>
                )}

                <button type="submit" className="btn btn-primary w-full" disabled={busy}>
                  {busy ? 'Lütfen bekleyin…' : COPY[mode].submit}
                </button>

                {mode === 'signup' && (
                  <p className="text-center text-xs text-muted">Ücretsiz planda 3 teklif. Kredi kartı gerekmez.</p>
                )}
                {mode === 'forgot' && (
                  <button type="button" className="btn btn-ghost w-full" onClick={() => setMode('login')}>
                    Giriş ekranına dön
                  </button>
                )}
              </form>
            </>
          )}
        </div>
      </main>

      {/* Ürünün kendisi: müşterinin onayladığı bir teklif kağıdı */}
      <aside className="hidden overflow-hidden border-l border-line bg-slate-100 lg:flex lg:items-center lg:justify-center lg:p-12" aria-hidden>
        <div className="w-full max-w-xl rotate-[0.6deg]">
          <QuotePaper quote={SAMPLE} compact showBranding={false} />
        </div>
      </aside>
    </div>
  );
}
