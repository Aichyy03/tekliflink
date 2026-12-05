import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext.jsx';
import AppShell from './components/AppShell.jsx';
import RequireAuth from './components/RequireAuth.jsx';

// Sayfalar ayrı paketlerde: müşteri linki yalnızca ihtiyaç duyduğu kodu indirir.
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Editor = lazy(() => import('./pages/Editor.jsx'));
const ClientQuote = lazy(() => import('./pages/ClientQuote.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const ResetPassword = lazy(() => import('./pages/ResetPassword.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

export default function App() {
  return (
    <AppProvider>
      <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <Routes>
        {/* Herkese açık: müşteri sayfası giriş gerektirmez, uygulama kabuğu olmadan açılır. */}
        <Route path="/teklif/:id" element={<ClientQuote />} />
        <Route path="/giris" element={<Login />} />
        <Route path="/kayit" element={<Login />} />
        <Route path="/sifre-yenile" element={<ResetPassword />} />

        {/* Yalnızca giriş yapmış kullanıcılar */}
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route index element={<Dashboard />} />
            <Route path="yeni" element={<Editor />} />
            <Route path="duzenle/:id" element={<Editor />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
      </Suspense>
    </AppProvider>
  );
}
