import { useState } from 'react';
import Modal from './Modal.jsx';
import { CheckIcon } from './Icons.jsx';
import { FREE_QUOTE_LIMIT, requestPro } from '../lib/storage.js';

const FREE_FEATURES = [`${FREE_QUOTE_LIMIT} teklif`, 'Link ve WhatsApp ile paylaşım', 'Müşteri onayı ve revize notu'];
const PRO_FEATURES = [
  'Sınırsız teklif',
  'Kendi logonuz, TeklifLink imzası olmadan',
  'Teklif açıldığında e-posta bildirimi',
  'Tekrar kullanılabilir hizmet kalemleri',
];

export default function ProModal({ open, onClose, reason, usage, onRequested }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isPro = usage.plan === 'pro';
  const requested = Boolean(usage.proRequestedAt);
  const used = Math.min(usage.used, FREE_QUOTE_LIMIT);

  async function request() {
    setBusy(true);
    setError('');
    try {
      await requestPro();
      await onRequested();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={isPro ? 'Pro plandasınız' : "Pro'ya geçin, teklif sınırı kalksın"}
      description={
        reason === 'limit'
          ? `Ücretsiz planın ${FREE_QUOTE_LIMIT} teklif hakkını kullandınız. Yeni teklif oluşturmak için Pro'ya geçin.`
          : isPro
            ? 'Sınırsız teklif oluşturabilirsiniz.'
            : `Ücretsiz planda ${FREE_QUOTE_LIMIT} teklif oluşturabilirsiniz.`
      }
    >
      {!isPro && (
        <div className="mb-6">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-ink-soft">Ücretsiz plan kullanımı</span>
            <span className="tabular font-medium">
              {used} / {FREE_QUOTE_LIMIT} teklif
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1" role="img" aria-label={`${used} / ${FREE_QUOTE_LIMIT} teklif kullanıldı`}>
            {Array.from({ length: FREE_QUOTE_LIMIT }, (_, i) => (
              <span key={i} className={`h-1.5 rounded-full ${i < used ? 'bg-ink' : 'bg-line'}`} />
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-lg border border-line p-4">
          <h3 className="font-medium">Ücretsiz</h3>
          <p className="mt-1 text-2xl font-semibold tabular">₺0</p>
          <ul className="mt-4 space-y-2 text-sm text-ink-soft">
            {FREE_FEATURES.map((f) => (
              <li key={f} className="flex gap-2">
                <CheckIcon className="mt-0.5 shrink-0 text-muted" />
                {f}
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-lg border-2 border-accent p-4">
          <h3 className="font-medium">Pro</h3>
          <p className="mt-1 text-2xl font-semibold tabular">
            ₺149 <span className="text-sm font-normal text-muted">/ ay</span>
          </p>
          <ul className="mt-4 space-y-2 text-sm text-ink-soft">
            {PRO_FEATURES.map((f) => (
              <li key={f} className="flex gap-2">
                <CheckIcon className="mt-0.5 shrink-0 text-accent" />
                {f}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted" role={error ? 'alert' : undefined}>
          {error ? (
            <span className="text-danger">{error}</span>
          ) : isPro ? (
            'Planınız hesabınıza tanımlı.'
          ) : requested ? (
            'Talebiniz alındı. Online ödeme açıldığında size e-postayla haber vereceğiz.'
          ) : (
            'Online ödeme çok yakında. Talep bırakın, Pro açıldığında ilk size haber verelim.'
          )}
        </p>
        {isPro ? (
          <button type="button" className="btn btn-secondary" onClick={onClose} data-autofocus>
            Kapat
          </button>
        ) : (
          <button type="button" className="btn btn-accent" onClick={request} disabled={busy || requested} data-autofocus>
            {requested ? 'Talep alındı' : "Pro'ya geç"}
          </button>
        )}
      </div>
    </Modal>
  );
}
