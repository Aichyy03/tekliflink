import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';

/** Oturum yoksa giriş ekranına yönlendirir; girişten sonra kullanıcı geldiği sayfaya döner. */
export default function RequireAuth() {
  const { user, authReady } = useApp();
  const location = useLocation();

  if (!authReady) {
    return <div className="min-h-dvh" aria-busy="true" aria-label="Oturum kontrol ediliyor" />;
  }
  if (!user) {
    return <Navigate to="/giris" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}
