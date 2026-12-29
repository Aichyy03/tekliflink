import { calcTotals, formatDate, formatMoney, formatQuantity, lineNet } from '../lib/quote.js';

/**
 * Müşterinin gördüğü teklif kağıdı. Editörde canlı önizleme, müşteri sayfasında
 * asıl belge olarak ve yazdırmada PDF çıktısı olarak aynı bileşen kullanılır.
 */
export default function QuotePaper({ quote, showBranding = true, animateStamp = false, compact = false }) {
  const { subtotal, vatLines, total } = calcTotals(quote.items);
  const items = quote.items.filter((it) => it.description || Number(it.unitPrice) > 0);
  const approved = quote.status === 'approved';
  const pad = compact ? 'px-6 py-7 sm:px-8' : 'px-6 py-8 sm:px-12 sm:py-12';

  return (
    <article className={`paper @container relative overflow-hidden text-ink ${pad}`} aria-label="Teklif belgesi">
      {/* Antet */}
      <header className="flex flex-col gap-6 border-b border-ink pb-6 @xl:flex-row @xl:items-start @xl:justify-between">
        <div className="min-w-0">
          <p className="font-serif text-2xl leading-tight font-semibold tracking-tight @xl:text-[1.75rem]">
            {quote.issuerName || <span className="text-line-strong">Şirket / freelancer adı</span>}
          </p>
          {quote.issuerContact && <p className="mt-1 text-sm text-muted">{quote.issuerContact}</p>}
        </div>
        <dl className="grid shrink-0 grid-cols-[auto_auto] gap-x-4 gap-y-1 text-sm @xl:text-right">
          <dt className="text-muted">Teklif no</dt>
          <dd className="tabular font-medium">{quote.number || 'Kaydedilince atanır'}</dd>
          <dt className="text-muted">Tarih</dt>
          <dd className="tabular">{formatDate(quote.createdAt || new Date().toISOString())}</dd>
          <dt className="text-muted">Geçerlilik</dt>
          <dd className="tabular">{formatDate(quote.validUntil)}</dd>
        </dl>
      </header>

      {/* Muhatap */}
      <section className="grid gap-6 py-7 @xl:grid-cols-2">
        <div>
          <p className="text-sm text-muted">Sayın</p>
          <p className="mt-0.5 text-lg font-medium">
            {quote.clientName || <span className="text-line-strong">Müşteri adı</span>}
          </p>
        </div>
        {quote.title && (
          <div>
            <p className="text-sm text-muted">Konu</p>
            <p className="mt-0.5 text-lg font-medium">{quote.title}</p>
          </div>
        )}
      </section>

      {/* Kalemler */}
      <section aria-label="Hizmet kalemleri">
        <div className="hidden grid-cols-[1fr_5.5rem_7.5rem_3.5rem_8rem] gap-3 border-y border-line py-2 text-xs font-medium text-muted @xl:grid">
          <span>Hizmet</span>
          <span className="text-right">Miktar</span>
          <span className="text-right">Birim fiyat</span>
          <span className="text-right">KDV</span>
          <span className="text-right">Tutar</span>
        </div>
        {items.length === 0 ? (
          <p className="border-b border-line py-6 text-center text-sm text-muted">Henüz hizmet kalemi eklenmedi.</p>
        ) : (
          <ul>
            {items.map((it) => (
              <li
                key={it.id}
                className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-b border-line py-3 text-sm @xl:grid-cols-[1fr_5.5rem_7.5rem_3.5rem_8rem] @xl:items-baseline"
              >
                <span className="font-medium break-words">{it.description || 'Adsız kalem'}</span>
                <span className="tabular hidden text-right @xl:block">{formatQuantity(it)}</span>
                <span className="tabular hidden text-right @xl:block">{formatMoney(it.unitPrice)}</span>
                <span className="tabular hidden text-right text-muted @xl:block">%{it.vatRate}</span>
                <span className="tabular row-span-2 text-right font-medium @xl:row-span-1">{formatMoney(lineNet(it))}</span>
                <span className="tabular text-xs text-muted @xl:hidden">
                  {formatQuantity(it)} × {formatMoney(it.unitPrice)}, KDV %{it.vatRate}
                </span>
              </li>
            ))}
          </ul>
        )}

        <dl className="ml-auto mt-5 w-full max-w-72 space-y-1.5 text-sm">
          <div className="flex justify-between gap-6">
            <dt className="text-muted">Ara toplam</dt>
            <dd className="tabular">{formatMoney(subtotal)}</dd>
          </div>
          {vatLines.map((v) => (
            <div key={v.rate} className="flex justify-between gap-6">
              <dt className="text-muted">KDV %{v.rate}</dt>
              <dd className="tabular">{formatMoney(v.amount)}</dd>
            </div>
          ))}
          <div className="mt-2 flex items-baseline justify-between gap-6 border-t border-ink pt-3">
            <dt className="font-medium">Genel toplam</dt>
            <dd className="tabular text-xl font-semibold tracking-tight">{formatMoney(total)}</dd>
          </div>
        </dl>
      </section>

      {/* Şartlar */}
      {quote.terms && (
        <section className={`mt-10 max-w-prose ${approved ? '@xl:pr-56' : ''}`}>
          <h3 className="text-sm font-medium">Ödeme ve teslim şartları</h3>
          <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-ink-soft">{quote.terms}</p>
        </section>
      )}

      {/* Onay mührü. Şart metni yoksa sağ altta toplamlar durur; mühür onları örtmesin diye sola geçer. */}
      {approved && (
        <div
          className={`stamp pointer-events-none mt-10 ml-auto w-fit px-5 py-3 text-center @xl:absolute @xl:bottom-14 @xl:mt-0 ${quote.terms ? '@xl:right-12' : '@xl:left-12'}`}
          data-animate={animateStamp ? 'true' : 'false'}
          role="img"
          aria-label={`Onaylandı, ${formatDate(quote.approvedAt)}`}
        >
          <p className="font-serif text-xl font-bold tracking-[0.18em]">ONAYLANDI</p>
          <p className="tabular mt-0.5 text-xs font-medium">{formatDate(quote.approvedAt)}</p>
          {quote.approvedBy && <p className="mt-0.5 max-w-44 truncate text-xs">{quote.approvedBy}</p>}
        </div>
      )}

      {showBranding && (
        <footer className="mt-12 border-t border-line pt-4 text-xs text-muted">Bu teklif TeklifLink ile hazırlandı.</footer>
      )}
    </article>
  );
}
