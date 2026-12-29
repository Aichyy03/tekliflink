import { STATUS } from './storage.js';
import { DEFAULT_UNIT, DEFAULT_VAT_RATE } from './items.js';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function lineNet(item) {
  return round2((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0));
}

/** Ara toplam, orana göre gruplanmış KDV ve genel toplam. */
export function calcTotals(items = []) {
  let subtotal = 0;
  const vatByRate = {};
  for (const it of items) {
    const net = lineNet(it);
    subtotal += net;
    const rate = Number(it.vatRate) || 0;
    if (rate > 0) vatByRate[rate] = (vatByRate[rate] || 0) + (net * rate) / 100;
  }
  const vatLines = Object.entries(vatByRate)
    .map(([rate, amount]) => ({ rate: Number(rate), amount: round2(amount) }))
    .sort((a, b) => a.rate - b.rate);
  const vatTotal = vatLines.reduce((s, v) => s + v.amount, 0);
  subtotal = round2(subtotal);
  return { subtotal, vatLines, vatTotal: round2(vatTotal), total: round2(subtotal + vatTotal) };
}

const moneyFmt = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  minimumFractionDigits: 2,
});

export const formatMoney = (n) => moneyFmt.format(Number(n) || 0);

const quantityFmt = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 });

/** Örn. "12,5 m²". Birimi olmayan eski kalemler "adet" sayılır. */
export const formatQuantity = (item) => `${quantityFmt.format(Number(item.quantity) || 0)} ${item.unit || DEFAULT_UNIT}`;

export function formatDate(value, opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!value) return '—';
  const d = value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', opts).format(d);
}

export function formatDateTime(value) {
  return formatDate(value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function todayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

export function isExpired(quote) {
  return Boolean(quote?.validUntil) && quote.validUntil < todayISO() && quote.status !== STATUS.APPROVED;
}

export const STATUS_META = {
  [STATUS.DRAFT]: { label: 'Taslak', tone: 'neutral' },
  [STATUS.SENT]: { label: 'Gönderildi', tone: 'ink' },
  [STATUS.VIEWED]: { label: 'Görüntülendi', tone: 'info' },
  [STATUS.APPROVED]: { label: 'Onaylandı', tone: 'success' },
  [STATUS.REVISION]: { label: 'Revize İstendi', tone: 'warning' },
};

export function shareUrl(id) {
  return `${window.location.origin}/teklif/${id}`;
}

export function whatsappUrl(quote) {
  const { total } = calcTotals(quote.items);
  const who = quote.clientName ? `Merhaba ${quote.clientName},` : 'Merhaba,';
  const text = `${who} ${quote.issuerName || 'tarafımızdan'} hazırlanan ${quote.number} numaralı teklifi (${formatMoney(total)}) aşağıdaki linkten inceleyip onaylayabilirsiniz:\n${shareUrl(quote.id)}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function emptyItem() {
  return { id: Math.random().toString(36).slice(2, 8), description: '', quantity: 1, unit: DEFAULT_UNIT, unitPrice: 0, vatRate: DEFAULT_VAT_RATE };
}

export function emptyQuote() {
  return {
    title: '',
    issuerName: '',
    issuerContact: '',
    clientName: '',
    validUntil: todayISO(14),
    items: [emptyItem()],
    terms: '%50 peşin, kalan %50 teslimde ödenir.\nTeslim süresi: onaydan itibaren 10 iş günü.',
  };
}
