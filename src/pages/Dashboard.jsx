import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { deleteQuote, listQuotes, markSent, STATUS } from '../lib/storage.js';
import { calcTotals, formatDateTime, formatMoney, isExpired, shareUrl, whatsappUrl } from '../lib/quote.js';
import { copyText } from '../lib/clipboard.js';
import StatusBadge from '../components/StatusBadge.jsx';
import Modal from '../components/Modal.jsx';
import { EyeIcon, LinkIcon, NoteIcon, PencilIcon, PlusIcon, TrashIcon, WhatsAppIcon } from '../components/Icons.jsx';

export default function Dashboard() {
  const { usage, refreshUsage, openPro, notify } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const highlight = location.state?.highlight;
  const [quotes, setQuotes] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    try {
      setQuotes(await listQuotes());
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    }
    refreshUsage();
  }, [refreshUsage]);

  /** Bir işlemi çalıştırır, hata olursa bildirim gösterir. */
  async function attempt(fn) {
    try {
      return await fn();
    } catch (err) {
      notify(err.message);
      return undefined;
    }
  }

  useEffect(() => {
    load();
    // Sekmeye dönüldüğünde müşteri yanıtlarını (görüntülendi/onay/revize) yeniden çek.
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  function startNew() {
    if (!usage.canCreate) openPro('limit');
    else navigate('/yeni');
  }

  async function handleCopy(q) {
    const ok = await copyText(shareUrl(q.id));
    notify(ok ? 'Teklif linki kopyalandı.' : 'Link kopyalanamadı, adres çubuğundan kopyalayın.');
    await attempt(() => markSent(q.id));
    load();
  }

  async function handleWhatsApp(q) {
    await attempt(() => markSent(q.id));
    load();
  }

  async function confirmDelete() {
    const target = toDelete;
    setToDelete(null);
    const done = await attempt(async () => {
      await deleteQuote(target.id);
      return true;
    });
    if (done) notify('Teklif silindi.');
    load();
  }

  if (loadError && quotes === null) {
    return (
      <div className="rounded-lg border border-line bg-white px-6 py-14 text-center" role="alert">
        <h1 className="text-lg font-semibold">Teklifler yüklenemedi</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">{loadError}</p>
        <button type="button" className="btn btn-secondary mt-6" onClick={load}>
          Tekrar dene
        </button>
      </div>
    );
  }

  if (quotes === null) {
    return <div className="h-64 animate-pulse rounded-lg border border-line bg-white" aria-busy="true" aria-label="Yükleniyor" />;
  }

  const waiting = quotes.filter((q) => q.status === STATUS.SENT || q.status === STATUS.VIEWED).length;
  const revisions = quotes.filter((q) => q.status === STATUS.REVISION).length;
  const approvedSum = quotes
    .filter((q) => q.status === STATUS.APPROVED)
    .reduce((s, q) => s + calcTotals(q.items).total, 0);

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tekliflerim</h1>
          {quotes.length > 0 && (
            <p className="mt-1 text-sm text-muted">
              {waiting > 0 ? `${waiting} teklif müşteri yanıtı bekliyor` : 'Yanıt bekleyen teklif yok'}
              {revisions > 0 && `, ${revisions} revize talebi var`}
              {approvedSum > 0 && (
                <>
                  . Onaylanan toplam: <span className="tabular font-medium text-accent-deep">{formatMoney(approvedSum)}</span>
                </>
              )}
            </p>
          )}
        </div>
        {quotes.length > 0 && (
          <button type="button" className="btn btn-primary self-start sm:self-auto" onClick={startNew}>
            <PlusIcon />
            Yeni teklif
          </button>
        )}
      </div>

      {usage.plan === 'free' && !usage.canCreate && (
        <div className="mt-6 flex flex-col gap-3 rounded-lg border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-soft">
            Ücretsiz planın <span className="tabular font-medium text-ink">{usage.limit}</span> teklif hakkını kullandınız. Yeni teklif için Pro'ya geçin ya da eski bir teklifi silin.
          </p>
          <button type="button" className="btn btn-accent btn-sm self-start sm:self-auto" onClick={() => openPro('limit')}>
            Pro'ya geç
          </button>
        </div>
      )}

      {quotes.length === 0 ? (
        <section className="mt-8 rounded-lg border border-dashed border-line-strong bg-white px-6 py-16 text-center">
          <h2 className="text-lg font-semibold">İlk teklifinizi hazırlayın</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Hizmetlerinizi ve fiyatları girin, linki müşterinize gönderin. Müşteriniz teklifi açtığında ve onayladığında burada görürsünüz.
          </p>
          <button type="button" className="btn btn-primary mt-6" onClick={startNew}>
            <PlusIcon />
            Teklif oluştur
          </button>
        </section>
      ) : (
        <section className="mt-6 overflow-hidden rounded-lg border border-line bg-white" aria-label="Teklif listesi">
          <div className="hidden grid-cols-[minmax(0,1fr)_9rem_9.5rem_17rem] gap-4 border-b border-line bg-slate-50 px-5 py-2.5 text-xs font-medium text-muted md:grid">
            <span>Müşteri ve konu</span>
            <span className="text-right">Tutar</span>
            <span>Durum</span>
            <span className="text-right">İşlemler</span>
          </div>
          <ul className="divide-y divide-line">
            {quotes.map((q) => (
              <QuoteRow
                key={q.id}
                quote={q}
                highlighted={q.id === highlight}
                onCopy={() => handleCopy(q)}
                onWhatsApp={() => handleWhatsApp(q)}
                onDelete={() => setToDelete(q)}
              />
            ))}
          </ul>
        </section>
      )}

      <Modal
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Teklif silinsin mi?"
        description={toDelete ? `${toDelete.number} numaralı teklif ve müşteri linki kalıcı olarak kaldırılır.` : ''}
      >
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={() => setToDelete(null)} data-autofocus>
            Vazgeç
          </button>
          <button type="button" className="btn bg-danger text-white" onClick={confirmDelete}>
            Teklifi sil
          </button>
        </div>
      </Modal>
    </>
  );
}

function IconAction({ label, children, ...props }) {
  const Tag = props.href ? 'a' : props.to ? Link : 'button';
  return (
    <Tag
      {...(Tag === 'button' ? { type: 'button' } : {})}
      {...props}
      aria-label={label}
      title={label}
      className="btn btn-ghost btn-sm size-8 px-0"
    >
      {children}
    </Tag>
  );
}

function QuoteRow({ quote: q, highlighted, onCopy, onWhatsApp, onDelete }) {
  const { total } = calcTotals(q.items);
  const expired = isExpired(q);

  return (
    <li className={`px-5 py-4 ${highlighted ? 'bg-accent-wash/50' : ''}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 md:grid-cols-[minmax(0,1fr)_9rem_9.5rem_17rem]">
        <div className="min-w-0">
          <Link to={`/duzenle/${q.id}`} className="block truncate font-medium hover:underline">
            {q.clientName || 'Adsız müşteri'}
          </Link>
          <p className="mt-0.5 truncate text-sm text-muted">
            <span className="tabular">{q.number}</span>
            {q.title && <span>, {q.title}</span>}
          </p>
        </div>
        <p className="tabular text-right font-medium">{formatMoney(total)}</p>
        <div className="col-span-2 flex flex-wrap items-center gap-2 md:col-span-1 md:block">
          <StatusBadge status={q.status} />
          <p className="text-xs text-muted md:mt-1">
            {expired ? <span className="text-danger">Süresi doldu</span> : statusTime(q)}
          </p>
        </div>
        <div className="col-span-2 -ml-2 flex items-center gap-0.5 md:col-span-1 md:ml-0 md:justify-end">
          <IconAction label="Linki kopyala" onClick={onCopy}>
            <LinkIcon />
          </IconAction>
          <IconAction
            label="WhatsApp'ta paylaş"
            href={whatsappUrl(q)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onWhatsApp}
          >
            <WhatsAppIcon className="text-[#128C4A]" />
          </IconAction>
          <IconAction label="Müşteri görünümünü önizle" to={`/teklif/${q.id}?onizleme=1`}>
            <EyeIcon />
          </IconAction>
          <IconAction label="Düzenle" to={`/duzenle/${q.id}`}>
            <PencilIcon />
          </IconAction>
          <IconAction label="Sil" onClick={onDelete}>
            <TrashIcon />
          </IconAction>
        </div>
      </div>
      {q.status === STATUS.REVISION && q.revisionNote && (
        <div className="mt-3 flex gap-2 rounded-md border border-warn/25 bg-warn-wash px-3 py-2 text-sm text-ink-soft">
          <NoteIcon className="mt-0.5 shrink-0 text-warn" />
          <p className="min-w-0 break-words">
            <span className="font-medium text-warn">Müşteri notu: </span>
            {q.revisionNote}
          </p>
        </div>
      )}
    </li>
  );
}

function statusTime(q) {
  switch (q.status) {
    case STATUS.APPROVED:
      return `${formatDateTime(q.approvedAt)}${q.approvedBy ? `, ${q.approvedBy}` : ''}`;
    case STATUS.REVISION:
      return formatDateTime(q.revisionAt);
    case STATUS.VIEWED:
      return formatDateTime(q.viewedAt);
    case STATUS.SENT:
      return formatDateTime(q.sentAt);
    default:
      return `Güncellendi ${formatDateTime(q.updatedAt)}`;
  }
}
