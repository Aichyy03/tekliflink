import { useEffect, useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { createQuote, getQuote, LimitReachedError, markSent, STATUS, updateQuote } from '../lib/storage.js';
import { calcTotals, emptyItem, emptyQuote, formatMoney, lineNet, shareUrl } from '../lib/quote.js';
import { DEFAULT_UNIT, UNITS, VAT_RATES } from '../lib/items.js';
import { copyText } from '../lib/clipboard.js';
import QuotePaper from '../components/QuotePaper.jsx';
import { ArrowLeftIcon, NoteIcon, PlusIcon, TrashIcon } from '../components/Icons.jsx';

function validate(form) {
  const errors = {};
  if (!form.issuerName.trim()) errors.issuerName = 'Teklifi veren şirket ya da kişi adını girin.';
  if (!form.clientName.trim()) errors.clientName = 'Müşteri adını girin.';
  if (!form.validUntil) errors.validUntil = 'Geçerlilik tarihi seçin.';
  if (!form.items.some((it) => it.description.trim())) errors.items = 'En az bir hizmet kalemine açıklama yazın.';
  return errors;
}

export default function Editor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { usage, refreshUsage, openPro, notify } = useApp();
  const [form, setForm] = useState(id ? null : emptyQuote());
  const [original, setOriginal] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [mobileTab, setMobileTab] = useState('form');

  useEffect(() => {
    if (!id) {
      setForm(emptyQuote());
      setOriginal(null);
      return;
    }
    getQuote(id)
      .catch(() => null)
      .then((q) => {
      if (!q) return setNotFound(true);
      setOriginal(q);
      setForm({
        title: q.title,
        issuerName: q.issuerName,
        issuerContact: q.issuerContact,
        clientName: q.clientName,
        validUntil: q.validUntil,
        items: q.items.length ? q.items : [emptyItem()],
        terms: q.terms,
      });
    });
  }, [id]);

  if (notFound) {
    return (
      <div className="rounded-lg border border-line bg-white px-6 py-14 text-center">
        <h1 className="text-lg font-semibold">Teklif bulunamadı</h1>
        <p className="mt-2 text-sm text-muted">Silinmiş olabilir. Listeye dönüp başka bir teklif seçin.</p>
        <Link to="/" className="btn btn-secondary mt-6">
          Tekliflerime dön
        </Link>
      </div>
    );
  }
  if (!form) return <div className="h-96 animate-pulse rounded-lg border border-line bg-white" aria-busy="true" />;

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };
  const setItem = (idx, key, value) => {
    setForm((f) => ({ ...f, items: f.items.map((it, i) => (i === idx ? { ...it, [key]: value } : it)) }));
    if (errors.items) setErrors((er) => ({ ...er, items: undefined }));
  };
  const addItem = () => setForm((f) => ({ ...f, items: [...f.items, emptyItem()] }));
  const removeItem = (idx) => setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));

  async function save({ share }) {
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) {
      setMobileTab('form');
      const first = document.querySelector('[aria-invalid="true"], [data-error]');
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      first?.focus?.({ preventScroll: true });
      return;
    }
    setSaving(true);
    try {
      const saved = id ? await updateQuote(id, form) : await createQuote(form);
      if (share) {
        await markSent(saved.id);
        const ok = await copyText(shareUrl(saved.id));
        notify(ok ? 'Kaydedildi, teklif linki kopyalandı.' : 'Kaydedildi. Linki listeden kopyalayın.');
      } else {
        notify(id ? 'Değişiklikler kaydedildi.' : 'Teklif taslak olarak kaydedildi.');
      }
      await refreshUsage();
      navigate('/', { state: { highlight: saved.id } });
    } catch (err) {
      if (err instanceof LimitReachedError) openPro('limit');
      else notify(err.message || 'Kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  const totals = calcTotals(form.items);
  const previewQuote = {
    ...form,
    number: original?.number,
    createdAt: original?.createdAt,
    status: original?.status === STATUS.APPROVED ? STATUS.DRAFT : original?.status,
  };
  const blockedByLimit = !id && !usage.canCreate;

  return (
    <div className="pb-24 lg:pb-0">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Link to="/" className="btn btn-ghost btn-sm -ml-3" aria-label="Tekliflerime dön">
          <ArrowLeftIcon />
          Tekliflerim
        </Link>
      </div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">{id ? 'Teklifi düzenle' : 'Yeni teklif'}</h1>
        {original && <p className="tabular mt-1 text-sm text-muted">{original.number}</p>}
      </div>

      {blockedByLimit && (
        <div className="mb-6 flex flex-col gap-3 rounded-lg border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-soft">Ücretsiz planda {usage.limit} teklif sınırına ulaştınız. Bu teklifi kaydetmek için Pro'ya geçin.</p>
          <button type="button" className="btn btn-accent btn-sm self-start" onClick={() => openPro('limit')}>
            Pro'ya geç
          </button>
        </div>
      )}
      {original?.status === STATUS.APPROVED && (
        <Notice tone="warn">
          Bu teklif müşteri tarafından onaylandı. Değişiklikleri kaydederseniz onay kaldırılır ve teklif taslağa döner.
        </Notice>
      )}
      {original?.status === STATUS.REVISION && original.revisionNote && (
        <Notice tone="warn" icon>
          <span className="font-medium text-warn">Müşterinin revize notu: </span>
          {original.revisionNote}
        </Notice>
      )}

      {/* Mobilde form / önizleme geçişi */}
      <div className="mb-4 grid grid-cols-2 rounded-lg border border-line bg-white p-1 lg:hidden" role="tablist" aria-label="Görünüm">
        {[
          ['form', 'Düzenle'],
          ['preview', 'Önizle'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mobileTab === key}
            onClick={() => setMobileTab(key)}
            className={`rounded-md py-1.5 text-sm font-medium transition-colors ${mobileTab === key ? 'bg-ink text-white' : 'text-ink-soft'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
        <form
          className={`space-y-8 ${mobileTab === 'form' ? '' : 'hidden lg:block'}`}
          onSubmit={(e) => {
            e.preventDefault();
            save({ share: false });
          }}
          noValidate
        >
          <Fieldset legend="Taraflar">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Şirket / freelancer adı" error={errors.issuerName}>
                {(p) => <input {...p} className="field" value={form.issuerName} onChange={set('issuerName')} placeholder="Örn. Atölye Kare Tasarım" autoComplete="organization" />}
              </Field>
              <Field label="İletişim (isteğe bağlı)">
                {(p) => <input {...p} className="field" value={form.issuerContact} onChange={set('issuerContact')} placeholder="E-posta veya telefon" />}
              </Field>
              <Field label="Müşteri adı" error={errors.clientName}>
                {(p) => <input {...p} className="field" value={form.clientName} onChange={set('clientName')} placeholder="Örn. Demir Lojistik A.Ş." />}
              </Field>
              <Field label="Geçerlilik tarihi" error={errors.validUntil}>
                {(p) => <input {...p} type="date" className="field tabular" value={form.validUntil} onChange={set('validUntil')} />}
              </Field>
              <div className="sm:col-span-2">
                <Field label="Teklif konusu (isteğe bağlı)">
                  {(p) => <input {...p} className="field" value={form.title} onChange={set('title')} placeholder="Örn. Kurumsal web sitesi yenileme" />}
                </Field>
              </div>
            </div>
          </Fieldset>

          <Fieldset legend="Hizmet kalemleri">
            <ul className="space-y-3" data-error={errors.items ? 'true' : undefined}>
              {form.items.map((it, idx) => (
                <li
                  key={it.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-md border border-line bg-canvas p-3"
                >
                  <input
                    className="field"
                    value={it.description}
                    onChange={(e) => setItem(idx, 'description', e.target.value)}
                    placeholder="Örn. Ana sayfa tasarımı"
                    aria-label={`Kalem ${idx + 1} açıklama`}
                    aria-invalid={errors.items && idx === 0 && !it.description.trim() ? 'true' : undefined}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost size-10 px-0"
                    onClick={() => removeItem(idx)}
                    disabled={form.items.length === 1}
                    aria-label={`Kalem ${idx + 1} sil`}
                    title="Kalemi sil"
                  >
                    <TrashIcon />
                  </button>
                  <div className="col-span-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                    <label className="text-xs text-muted">
                      Miktar
                      <input
                        className="field field-num mt-1"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={it.quantity}
                        onChange={(e) => setItem(idx, 'quantity', e.target.value)}
                        aria-label={`Kalem ${idx + 1} miktar`}
                      />
                    </label>
                    <label className="text-xs text-muted">
                      Birim
                      <select
                        className="field mt-1"
                        value={it.unit || DEFAULT_UNIT}
                        onChange={(e) => setItem(idx, 'unit', e.target.value)}
                        aria-label={`Kalem ${idx + 1} birim`}
                      >
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-muted">
                      Birim fiyat (₺)
                      <input
                        className="field field-num mt-1"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={it.unitPrice}
                        onChange={(e) => setItem(idx, 'unitPrice', e.target.value)}
                        aria-label={`Kalem ${idx + 1} birim fiyat`}
                      />
                    </label>
                    <label className="text-xs text-muted">
                      KDV
                      <select
                        className="field mt-1"
                        value={it.vatRate}
                        onChange={(e) => setItem(idx, 'vatRate', Number(e.target.value))}
                        aria-label={`Kalem ${idx + 1} KDV oranı`}
                      >
                        {VAT_RATES.map((r) => (
                          <option key={r} value={r}>
                            %{r}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p className="tabular col-span-2 text-right text-sm font-medium">
                    {formatMoney(lineNet(it))}
                  </p>
                </li>
              ))}
            </ul>
            {errors.items && <p className="mt-2 text-sm text-danger">{errors.items}</p>}
            <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={addItem}>
              <PlusIcon />
              Kalem ekle
            </button>

            <dl className="mt-5 space-y-1 border-t border-line pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Ara toplam</dt>
                <dd className="tabular">{formatMoney(totals.subtotal)}</dd>
              </div>
              {totals.vatLines.map((v) => (
                <div key={v.rate} className="flex justify-between">
                  <dt className="text-muted">KDV %{v.rate}</dt>
                  <dd className="tabular">{formatMoney(v.amount)}</dd>
                </div>
              ))}
              <div className="flex justify-between pt-1 text-base font-semibold">
                <dt>Genel toplam</dt>
                <dd className="tabular">{formatMoney(totals.total)}</dd>
              </div>
            </dl>
          </Fieldset>

          <Fieldset legend="Ödeme ve teslim şartları">
            <Field label="Şartlar" hideLabel>
              {(p) => (
                <textarea
                  {...p}
                  className="field"
                  rows={4}
                  value={form.terms}
                  onChange={set('terms')}
                  placeholder="Ödeme planı, teslim süresi, revizyon hakkı…"
                />
              )}
            </Field>
          </Fieldset>

          {/* Masaüstü aksiyonları */}
          <div className="hidden items-center justify-end gap-2 border-t border-line pt-6 lg:flex">
            <button type="submit" className="btn btn-secondary" disabled={saving || blockedByLimit}>
              {id ? 'Kaydet' : 'Taslak olarak kaydet'}
            </button>
            <button type="button" className="btn btn-primary" disabled={saving || blockedByLimit} onClick={() => save({ share: true })}>
              Kaydet ve linki kopyala
            </button>
          </div>
        </form>

        <aside
          className={`lg:sticky lg:top-20 ${mobileTab === 'preview' ? '' : 'hidden lg:block'}`}
          aria-label="Müşterinin göreceği önizleme"
        >
          <p className="mb-2 hidden text-xs text-muted lg:block">Müşterinizin göreceği önizleme</p>
          <div className="lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
            <QuotePaper quote={previewQuote} compact showBranding={usage.plan !== 'pro'} />
          </div>
        </aside>
      </div>

      {/* Mobil yapışkan aksiyon çubuğu */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <div className="mr-auto">
            <p className="text-xs text-muted">Genel toplam</p>
            <p className="tabular font-semibold">{formatMoney(totals.total)}</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" disabled={saving || blockedByLimit} onClick={() => save({ share: false })}>
            Kaydet
          </button>
          <button type="button" className="btn btn-primary btn-sm" disabled={saving || blockedByLimit} onClick={() => save({ share: true })}>
            Kaydet ve paylaş
          </button>
        </div>
      </div>
    </div>
  );
}

function Fieldset({ legend, children }) {
  return (
    <fieldset className="rounded-lg border border-line bg-white p-5 sm:p-6">
      <legend className="sr-only">{legend}</legend>
      <h2 className="mb-4 font-semibold" aria-hidden>
        {legend}
      </h2>
      {children}
    </fieldset>
  );
}

function Field({ label, error, hideLabel, children }) {
  const id = useId();
  const errId = `${id}-err`;
  return (
    <div>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'field-label'}>
        {label}
      </label>
      {children({ id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': error ? errId : undefined })}
      {error && (
        <p id={errId} className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Notice({ tone, icon, children }) {
  return (
    <div
      className={`mb-6 flex gap-2 rounded-lg border px-4 py-3 text-sm text-ink-soft ${tone === 'warn' ? 'border-warn/25 bg-warn-wash' : 'border-line bg-white'}`}
    >
      {icon && <NoteIcon className="mt-0.5 shrink-0 text-warn" />}
      <p className="min-w-0 break-words">{children}</p>
    </div>
  );
}
