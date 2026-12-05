/** Kimlik doğrulama servis katmanı (Supabase Auth, e-posta + şifre). */
import { supabase } from './supabase.js';

const MESSAGES = {
  invalid_credentials: 'E-posta veya şifre hatalı.',
  email_not_confirmed: 'E-posta adresinizi henüz doğrulamadınız. Gelen kutunuzdaki linke tıklayın.',
  user_already_exists: 'Bu e-postayla zaten bir hesap var. Giriş yapın.',
  email_exists: 'Bu e-postayla zaten bir hesap var. Giriş yapın.',
  weak_password: 'Şifre çok zayıf. En az 8 karakter, harf ve rakam kullanın.',
  over_email_send_rate_limit: 'Çok fazla e-posta istendi. Birkaç dakika sonra tekrar deneyin.',
  over_request_rate_limit: 'Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar deneyin.',
  email_address_invalid: 'Geçerli bir e-posta adresi girin.',
  validation_failed: 'Geçerli bir e-posta adresi ve şifre girin.',
  same_password: 'Yeni şifre eskisiyle aynı olamaz.',
  signup_disabled: 'Yeni kayıtlar şu an kapalı.',
};

export function authErrorMessage(error) {
  if (!error) return '';
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code];
  const msg = (error.message || '').toLowerCase();
  if (msg.includes('invalid login credentials')) return MESSAGES.invalid_credentials;
  if (msg.includes('email not confirmed')) return MESSAGES.email_not_confirmed;
  if (msg.includes('already registered')) return MESSAGES.user_already_exists;
  if (msg.includes('failed to fetch')) return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
  return 'İşlem tamamlanamadı. Lütfen tekrar deneyin.';
}

export async function getSession() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function onAuthChange(callback) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => callback(event, session));
  return () => data.subscription.unsubscribe();
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(authErrorMessage(error));
  return data.session;
}

/** E-posta doğrulaması açıksa session null döner; kullanıcıya e-postasını kontrol etmesini söyleyin. */
export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: `${window.location.origin}/` },
  });
  if (error) throw new Error(authErrorMessage(error));
  // Supabase, kayıtlı e-postayı sızdırmamak için hata yerine boş identities döndürebilir.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error(MESSAGES.user_already_exists);
  }
  return { session: data.session, needsConfirmation: !data.session };
}

export async function signOut() {
  await supabase.auth.signOut();
}

export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/sifre-yenile`,
  });
  if (error) throw new Error(authErrorMessage(error));
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(authErrorMessage(error));
}
