import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { approveQuote, getPublicQuote, markViewed, QuoteChangedError, requestRevision, STATUS } from '../lib/storage.js';
import { calcTotals, formatDate, formatMoney, isExpired } from '../lib/quote.js';
import QuotePaper from '../components/QuotePaper.jsx';
import Modal from '../components/Modal.jsx';
import { ArrowLeftIcon, CheckIcon, LogoMark, NoteIcon, PrinterIcon } from '../components/Icons.jsx';

export default function ClientQuote() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const previewParam = params.get('onizleme') === '1';
  const { notify } = useApp();
  const [quote, setQuote] = useState(undefined);
  const [loadError, setLoadError] = useState('');
  const [dialog, setDialog] = useState(null); // 'approve' | 'revise'
  const [justApproved, setJustApproved] = useState(false);
  const paperRef = useRef(null);
  // Teklifin sahibi kendi linkini açarsa otomatik önizleme moduna geçer (sunucu da onay/görüntülenmeyi engeller).
  const isPreview = previewParam || Boolean(quote?.isOwner);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        // Giriş gerektirmez: güvenli RPC ile yalnızca bu teklif okunur; müşteri açışı "Görüntülendi" yapar.
        const q = previewParam ? await getPublicQuote(id) : await markViewed(id);
        if (alive) setQuote(q);
      } catch (err) {
        if (alive) setLoadError(err.message);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, previewParam]);

  useEffect(() => {
    if (quote) document.title = `${quote.number} ${quote.issuerName ? `| ${quote.issuerName}` : ''} teklifi`;
    return () => {
      document.title = 'TeklifLink';
    };
  }, [quote]);

  if (loadError) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center" role="alert">
        <LogoMark width={32} height={32} />
        <h1 className="mt-6 text-xl font-semibold">Teklif şu an açılamıyor</h1>
        <p className="mt-2 text-sm text-muted">{loadError}</p>
        <button type="button" className="btn btn-secondary mt-6" onClick={() => window.location.reload()}>
          Sayfayı yenile
        </button>
      </div>
    );
  }

  if (quote === undefined) {
    return <div className="mx-auto mt-16 h-[60vh] max-w-3xl animate-pulse rounded border border-line bg-white" aria-busy="true" />;
  }

  if (quote === null) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
        <LogoMark width={32} height={32} />
        <h1 className="mt-6 text-xl font-semibold">Bu teklif bulunamadı</h1>
        <p className="mt-2 text-sm text-muted">
          Link eksik kopyalanmış ya da teklif kaldırılmış olabilir. Teklifi gönderen kişiden yeni bir link isteyin.
        </p>
      </div>
    );
  }

  const expired = isExpired(quote);
  const approved = quote.status === STATUS.APPROVED;
  const { total } = calcTotals(quote.items);

  async function handleApprove(name) {
    try {
      const q = await approveQuote(quote.id, name, quote.contentVersion);
      setDialog(null);
      setJustApproved(true);
      setQuote(q);
      notify('Teklif onaylandı.');
      requestAnimationFrame(() => paperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }));
    } catch (err) {
      notify(err.message);
      if (err instanceof QuoteChangedError) {
        setDialog(null);
        const fresh = await markViewed(quote.id).catch(() => null);
        if (fresh) setQuote(fresh);
        else window.location.reload();
      }
    }
  }

  async function handleRevise(note) {
    try {
      const q = await requestRevision(quote.id, note);
      setDialog(null);
      setQuote(q);
      notify('Revize talebiniz iletildi.');
      return true;
    } catch (err) {
      notify(err.message);
      return false;
    }
  }

  return (
    <div className="min-h-dvh">
      {isPreview && (
        <div className="no-print border-b border-ink bg-ink text-white">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-sm sm:px-6">
            <Link to="/" className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline">
              <ArrowLeftIcon />
              Tekliflerim
            </Link>
            <span className="text-slate-300">Önizleme: müşteriniz bu sayfayı böyle görür. Onay ve revize, hesabınızla giriş yapmamış biri açtığında çalışır.</span>
          </div>
        </div>
      )}

      <header className="no-print mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 pt-6 pb-4 sm:px-6">
        <p className="text-sm text-muted">
          <span className="font-medium text-ink">{quote.issuerName}</span> size bir teklif gönderdi
        </p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
          <PrinterIcon />
          PDF indir / Yazdır
        </button>
      </header>

      <main className="print-reset mx-auto max-w-3xl px-4 pb-40 sm:px-6">
        <div ref={paperRef}>
          <QuotePaper quote={quote} animateStamp={justApproved} showBranding={quote.showBranding} />
        </div>

        <section className="no-print mt-6" aria-label="Teklif yanıtı">
          {approved ? (
            <div className="flex gap-3 rounded-lg border border-accent/30 bg-accent-wash p-4 text-sm">
              <CheckIcon className="mt-0.5 shrink-0 text-accent" />
              <p>
                <span className="font-medium text-accent-deep">Teklif {formatDate(quote.approvedAt)} tarihinde onaylandı.</span>{' '}
                <span className="text-ink-soft">{quote.issuerName} onayınızı görüyor ve sizinle iletişime geçecek.</span>
              </p>
            </div>
          ) : (
            <>
              {quote.status === STATUS.REVISION && quote.revisionNote && (
                <div className="mb-4 flex gap-3 rounded-lg border border-warn/25 bg-warn-wash p-4 text-sm">
                  <NoteIcon className="mt-0.5 shrink-0 text-warn" />
                  <div className="min-w-0">
                    <p className="font-medium text-warn">Revize talebiniz iletildi</p>
                    <p className="mt-1 break-words text-ink-soft">“{quote.revisionNote}”</p>
                  </div>
                </div>
              )}
              {expired && (
                <p className="mb-4 rounded-lg border border-line bg-white p-4 text-sm text-ink-soft">
                  Bu teklifin geçerlilik süresi {formatDate(quote.validUntil)} tarihinde doldu. Güncel teklif için {quote.issuerName} ile iletişime geçin ya da revize isteyin.
                </p>
              )}
            </>
          )}
        </section>
      </main>

      {!approved && (
        <div className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-6">
            <div className="sm:mr-auto">
              <p className="text-xs text-muted">Genel toplam, KDV dahil</p>
              <p className="tabular text-lg font-semibold">{formatMoney(total)}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button type="button" className="btn btn-secondary" onClick={() => setDialog('revise')} disabled={isPreview}>
                Revize iste
              </button>
              <button type="button" className="btn btn-accent sm:px-6" onClick={() => setDialog('approve')} disabled={isPreview || expired}>
                <CheckIcon />
                Teklifi onayla
              </button>
            </div>
          </div>
        </div>
      )}

      <ApproveDialog open={dialog === 'approve'} quote={quote} total={total} onClose={() => setDialog(null)} onConfirm={handleApprove} />
      <ReviseDialog open={dialog === 'revise'} onClose={() => setDialog(null)} onConfirm={handleRevise} />
    </div>
  );
}

function ApproveDialog({ open, quote, total, onClose, onConfirm }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title="Teklifi onaylıyor musunuz?" description={`${quote.issuerName} onayınızı hemen görecek.`}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await onConfirm(name);
          setBusy(false);
        }}
      >
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 rounded-md border border-line bg-canvas p-4 text-sm">
          <dt className="text-muted">Teklif no</dt>
          <dd className="tabular text-right">{quote.number}</dd>
          <dt className="text-muted">Teklifi veren</dt>
          <dd className="truncate text-right">{quote.issuerName}</dd>
          <dt className="text-muted">Genel toplam</dt>
          <dd className="tabular text-right font-semibold">{formatMoney(total)}</dd>
        </dl>
        <label htmlFor="approver" className="field-label mt-5">
          Adınız soyadınız (isteğe bağlı)
        </label>
        <input id="approver" className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" data-autofocus />
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="btn btn-accent" disabled={busy}>
            <CheckIcon />
            Onayla
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ReviseDialog({ open, onClose, onConfirm }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title="Revize isteyin" description="Neyin değişmesini istediğinizi yazın, teklifi hazırlayan kişiye iletilir.">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!note.trim()) {
            setError('Lütfen kısa bir not yazın.');
            return;
          }
          setBusy(true);
          const ok = await onConfirm(note);
          setBusy(false);
          if (ok) setNote('');
        }}
        noValidate
      >
        <label htmlFor="revise-note" className="field-label">
          Notunuz
        </label>
        <textarea
          id="revise-note"
          className="field"
          rows={5}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (error) setError('');
          }}
          placeholder="Örn. Bakım hizmetini çıkarıp teslim süresini 3 haftaya çekebilir miyiz?"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? 'revise-err' : undefined}
          maxLength={1000}
          data-autofocus
        />
        {error && (
          <p id="revise-err" className="mt-1.5 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Revize talebini gönder
          </button>
        </div>
      </form>
    </Modal>
  );
}
