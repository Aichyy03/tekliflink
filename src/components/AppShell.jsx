import { Link, NavLink, Outlet } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { LogoMark, PlusIcon } from './Icons.jsx';

export default function AppShell() {
  const { usage, openPro, user, logout } = useApp();
  const isPro = usage.plan === 'pro';

  function startNew(e) {
    if (!usage.canCreate) {
      e.preventDefault();
      openPro('limit');
    }
  }

  const navCls = ({ isActive }) =>
    `rounded-md px-3 py-1.5 text-sm transition-colors ${isActive ? 'bg-slate-100 font-medium text-ink' : 'text-ink-soft hover:text-ink'}`;

  return (
    <div className="min-h-dvh">
      <header className="no-print sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight" aria-label="TeklifLink ana sayfa">
            <LogoMark />
            <span className="hidden sm:inline">TeklifLink</span>
          </Link>
          <nav className="ml-2 flex items-center gap-1" aria-label="Ana menü">
            <NavLink to="/" end className={navCls}>
              Tekliflerim
            </NavLink>
            <NavLink to="/yeni" className={navCls} onClick={startNew}>
              <span className="inline-flex items-center gap-1">
                <PlusIcon className="hidden sm:block" />
                Yeni teklif
              </span>
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {isPro ? (
              <button
                type="button"
                onClick={() => openPro()}
                className="rounded-full border border-accent/40 bg-accent-wash px-2.5 py-1 text-xs font-medium text-accent-deep"
              >
                Pro
              </button>
            ) : (
              <>
                <span className="tabular hidden text-xs text-muted sm:inline" title="Ücretsiz plan kullanımı">
                  {Math.min(usage.used, usage.limit)} / {usage.limit} teklif
                </span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => openPro()}>
                  Pro'ya Geç
                </button>
              </>
            )}
            <span className="hidden h-5 w-px bg-line md:block" aria-hidden />
            <span className="hidden max-w-44 truncate text-xs text-muted md:inline" title={user?.email}>
              {user?.email}
            </span>
            <button type="button" className="btn btn-ghost btn-sm -mr-2" onClick={logout}>
              Çıkış
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}
