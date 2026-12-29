/**
 * TeklifLink veri servis katmanı (Supabase).
 *
 * Uygulamanın geri kalanı yalnızca bu dosyadaki fonksiyonları çağırır ve
 * camelCase nesnelerle çalışır; snake_case <-> camelCase dönüşümü burada yapılır.
 *
 * Yetki modeli (bkz. supabase-schema.sql):
 *  - Sahip işlemleri (liste, oluştur, düzenle, sil, gönderildi) => RLS'li tablo erişimi.
 *  - Müşteri işlemleri (görüntüle, onayla, revize) => security definer RPC'ler;
 *    giriş gerektirmez, yalnızca teklif id'si ile tek satıra dokunur.
 *  - Teklif numarası ve 3 teklif sınırı veritabanı tetikleyicisinde uygulanır.
 */
import { supabase } from './supabase.js';
import { DEFAULT_UNIT, DEFAULT_VAT_RATE, UNITS, VAT_RATES } from './items.js';

export const FREE_QUOTE_LIMIT = 3;

export const STATUS = {
  DRAFT: 'draft',
  SENT: 'sent',
  VIEWED: 'viewed',
  APPROVED: 'approved',
  REVISION: 'revision',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isQuoteId = (id) => typeof id === 'string' && UUID_RE.test(id);

/* ---------- hatalar ---------- */

export class LimitReachedError extends Error {
  constructor() {
    super(`Ücretsiz planda en fazla ${FREE_QUOTE_LIMIT} teklif oluşturabilirsiniz.`);
    this.name = 'LimitReachedError';
  }
}

export class QuoteChangedError extends Error {
  constructor() {
    super('Teklif siz incelerken güncellendi. Lütfen yeni halini kontrol edip tekrar onaylayın.');
    this.name = 'QuoteChangedError';
  }
}

const SERVER_MESSAGES = {
  QUOTE_NOT_APPROVABLE: 'Bu teklif onaylanamıyor. Süresi dolmuş ya da zaten onaylanmış olabilir.',
  QUOTE_NOT_REVISABLE: 'Onaylanmış bir teklif için revize istenemez.',
  INVALID_NOTE: 'Revize notu 1 ile 1000 karakter arasında olmalı.',
  NOT_AUTHENTICATED: 'Oturumunuz kapanmış. Lütfen tekrar giriş yapın.',
};

function toError(error, fallback = 'İşlem tamamlanamadı. Lütfen tekrar deneyin.') {
  const msg = error?.message || '';
  if (msg.includes('LIMIT_REACHED')) return new LimitReachedError();
  if (msg.includes('QUOTE_CHANGED')) return new QuoteChangedError();
  for (const [code, text] of Object.entries(SERVER_MESSAGES)) {
    if (msg.includes(code)) return new Error(text);
  }
  if (['PGRST205', 'PGRST202', '42P01', '42883'].includes(error?.code)) {
    return new Error('Veritabanı tabloları bulunamadı. supabase-schema.sql dosyasını Supabase SQL Editor’de çalıştırın.');
  }
  if (msg.toLowerCase().includes('failed to fetch')) {
    return new Error('Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.');
  }
  return new Error(fallback);
}

function unwrap({ data, error }, fallback) {
  if (error) {
    console.error('[storage]', error);
    throw toError(error, fallback);
  }
  return data;
}

/* ---------- dönüşümler ---------- */

export function createId(length = 8) {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(length);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function sanitize(input) {
  return {
    title: String(input.title ?? '').trim(),
    issuer_name: String(input.issuerName ?? '').trim(),
    issuer_contact: String(input.issuerContact ?? '').trim(),
    client_name: String(input.clientName ?? '').trim(),
    valid_until: input.validUntil || null,
    items: (input.items || []).map((it) => ({
      id: it.id || createId(6),
      description: String(it.description ?? '').trim(),
      quantity: Number(it.quantity) || 0,
      // Varsayılan birim yazılmaz: yazılsaydı birimsiz eski bir teklif değişmeden kaydedildiğinde
      // içeriği farklı sayılır ve onayı düşerdi.
      ...(it.unit !== DEFAULT_UNIT && UNITS.includes(it.unit) ? { unit: it.unit } : {}),
      unitPrice: Number(it.unitPrice) || 0,
      vatRate: VAT_RATES.includes(Number(it.vatRate)) ? Number(it.vatRate) : DEFAULT_VAT_RATE,
    })),
    terms: String(input.terms ?? '').trim(),
  };
}

function fromRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    number: r.number,
    title: r.title ?? '',
    issuerName: r.issuer_name ?? '',
    issuerContact: r.issuer_contact ?? '',
    clientName: r.client_name ?? '',
    validUntil: r.valid_until ?? '',
    items: Array.isArray(r.items) ? r.items : [],
    terms: r.terms ?? '',
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    sentAt: r.sent_at ?? null,
    viewedAt: r.viewed_at ?? null,
    approvedAt: r.approved_at ?? null,
    approvedBy: r.approved_by ?? '',
    revisionNote: r.revision_note ?? '',
    revisionAt: r.revision_at ?? null,
    contentVersion: r.content_version,
    // Yalnızca müşteri (public) görünümünde sunucudan gelir:
    showBranding: r.show_branding ?? true,
    isOwner: r.is_owner ?? false,
  };
}

/* ---------- plan / kullanım ---------- */

export async function getUsage() {
  const [{ data: profile, error: pErr }, { count, error: cErr }] = await Promise.all([
    supabase.from('profiles').select('plan, pro_requested_at').maybeSingle(),
    supabase.from('quotes').select('id', { count: 'exact', head: true }),
  ]);
  if (pErr || cErr) {
    console.error('[storage]', pErr || cErr);
    throw toError(pErr || cErr);
  }
  const plan = profile?.plan === 'pro' ? 'pro' : 'free';
  const used = count ?? 0;
  const limit = plan === 'pro' ? Infinity : FREE_QUOTE_LIMIT;
  return { plan, used, limit, canCreate: used < limit, proRequestedAt: profile?.pro_requested_at ?? null };
}

/** Ödeme altyapısı gelene kadar Pro talebini kaydeder. Planı değiştirmez. */
export async function requestPro() {
  unwrap(await supabase.rpc('request_pro'), 'Talebiniz kaydedilemedi.');
}

/* ---------- sahip işlemleri ---------- */

export async function listQuotes() {
  const data = unwrap(
    await supabase.from('quotes').select('*').order('updated_at', { ascending: false }),
    'Teklifler yüklenemedi.',
  );
  return data.map(fromRow);
}

export async function getQuote(id) {
  if (!isQuoteId(id)) return null;
  return fromRow(unwrap(await supabase.from('quotes').select('*').eq('id', id).maybeSingle(), 'Teklif yüklenemedi.'));
}

export async function createQuote(input) {
  // Numara, sahip, durum ve sınır kontrolü veritabanı tetikleyicisinde.
  return fromRow(unwrap(await supabase.from('quotes').insert(sanitize(input)).select().single(), 'Teklif kaydedilemedi.'));
}

/** Onaylanmış bir teklifin içeriği değişirse veritabanı onayı düşürür ve teklif taslağa döner. */
export async function updateQuote(id, input) {
  return fromRow(
    unwrap(
      await supabase.from('quotes').update(sanitize(input)).eq('id', id).select().single(),
      'Değişiklikler kaydedilemedi.',
    ),
  );
}

export async function deleteQuote(id) {
  unwrap(await supabase.from('quotes').delete().eq('id', id), 'Teklif silinemedi.');
}

/** Link kopyalandığında / paylaşıldığında çağrılır. */
export async function markSent(id) {
  unwrap(await supabase.rpc('mark_quote_sent', { p_id: id }), 'Durum güncellenemedi.');
  return getQuote(id);
}

/* ---------- müşteri (giriş gerektirmez) ---------- */

export async function getPublicQuote(id) {
  if (!isQuoteId(id)) return null;
  return fromRow(unwrap(await supabase.rpc('get_public_quote', { p_id: id }), 'Teklif yüklenemedi.'));
}

/** Müşteri linki açtığında çağrılır. Sahibin kendi açışı sunucuda yok sayılır. */
export async function markViewed(id) {
  if (!isQuoteId(id)) return null;
  return fromRow(unwrap(await supabase.rpc('mark_quote_viewed', { p_id: id }), 'Teklif yüklenemedi.'));
}

/** version: müşterinin ekranda gördüğü teklifin contentVersion değeri. */
export async function approveQuote(id, approvedBy, version) {
  return fromRow(
    unwrap(
      await supabase.rpc('approve_quote', { p_id: id, p_name: String(approvedBy || '').trim(), p_version: version }),
      'Teklif onaylanamadı.',
    ),
  );
}

export async function requestRevision(id, note) {
  return fromRow(
    unwrap(
      await supabase.rpc('request_quote_revision', { p_id: id, p_note: String(note || '').trim() }),
      'Revize talebi gönderilemedi.',
    ),
  );
}
