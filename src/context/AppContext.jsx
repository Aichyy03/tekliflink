import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getUsage } from '../lib/storage.js';
import { getSession, onAuthChange, signOut } from '../lib/auth.js';
import ProModal from '../components/ProModal.jsx';
import Toast from '../components/Toast.jsx';

const AppContext = createContext(null);

const EMPTY_USAGE = { plan: 'free', used: 0, limit: 3, canCreate: true, proRequestedAt: null };

export function AppProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = henüz bilinmiyor
  const [usage, setUsage] = useState(EMPTY_USAGE);
  const [proOpen, setProOpen] = useState(false);
  const [proReason, setProReason] = useState(null);
  const [toast, setToast] = useState({ message: '', show: false });
  const toastTimer = useRef(null);
  const userId = session?.user?.id ?? null;

  useEffect(() => {
    let alive = true;
    getSession().then((s) => alive && setSession(s ?? null));
    // Not: bu callback içinde Supabase çağrısı yapmıyoruz (kilitlenmeyi önlemek için).
    const unsubscribe = onAuthChange((_event, s) => setSession(s ?? null));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const refreshUsage = useCallback(async () => {
    if (!userId) {
      setUsage(EMPTY_USAGE);
      return;
    }
    try {
      setUsage(await getUsage());
    } catch {
      // Kullanım bilgisi alınamazsa arayüz çalışmaya devam eder; sınır veritabanında uygulanır.
    }
  }, [userId]);

  useEffect(() => {
    refreshUsage();
  }, [refreshUsage]);

  const openPro = useCallback((reason = null) => {
    setProReason(reason);
    setProOpen(true);
  }, []);

  const notify = useCallback((message) => {
    clearTimeout(toastTimer.current);
    setToast({ message, show: true });
    toastTimer.current = setTimeout(() => setToast((t) => ({ ...t, show: false })), 2800);
  }, []);

  const logout = useCallback(async () => {
    await signOut();
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      authReady: session !== undefined,
      logout,
      usage,
      refreshUsage,
      openPro,
      notify,
    }),
    [session, logout, usage, refreshUsage, openPro, notify],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <ProModal
        open={proOpen}
        reason={proReason}
        usage={usage}
        onClose={() => setProOpen(false)}
        onRequested={async () => {
          await refreshUsage();
          notify('Talebiniz alındı. Pro açıldığında size e-postayla haber vereceğiz.');
        }}
      />
      <Toast message={toast.message} show={toast.show} />
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp, AppProvider içinde kullanılmalı.');
  return ctx;
}
