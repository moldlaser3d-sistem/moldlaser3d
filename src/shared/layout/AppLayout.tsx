import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Menu, WifiOff, X } from 'lucide-react';
import { findNavByPath } from '@/app/navigation';
import { connection } from '@/services/database';
import { cn } from '@/shared/lib/cn';
import { BrandMark } from './BrandMark';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  const current = findNavByPath(pathname);

  const [online, setOnline] = useState(connection.online);
  useEffect(() => connection.subscribe(setOnline), []);

  const pageLabel = current?.item.label;
  useEffect(() => {
    document.title = pageLabel ? `${pageLabel} · SIGMOL` : 'SIGMOL · Moldlaser 3D';
    window.scrollTo({ top: 0 });
  }, [pathname, pageLabel]);

  return (
    <div className="min-h-screen bg-surface-muted">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 lg:block">
        <Sidebar />
      </aside>

      {/* Topbar mobile */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/5 bg-ink px-4 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
          aria-label="Abrir menu"
        >
          <Menu size={22} />
        </button>
        <BrandMark compact />
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-black tracking-[0.08em] text-white">SIGMOL</p>
          {current && <p className="truncate text-[11px] text-slate-400">{current.item.label}</p>}
        </div>
      </header>

      {/* Drawer mobile */}
      <div className={cn('fixed inset-0 z-40 lg:hidden', mobileOpen ? 'pointer-events-auto' : 'pointer-events-none')}>
        <div
          className={cn('absolute inset-0 bg-ink/60 transition-opacity', mobileOpen ? 'opacity-100' : 'opacity-0')}
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
        <aside
          className={cn(
            'absolute inset-y-0 left-0 w-[85%] max-w-xs shadow-2xl transition-transform',
            mobileOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
            aria-label="Fechar menu"
          >
            <X size={20} />
          </button>
          <Sidebar onNavigate={() => setMobileOpen(false)} />
        </aside>
      </div>

      <main className="lg:pl-72">
        {!online && (
          <div
            role="alert"
            className="sticky top-14 z-20 flex items-center gap-2 bg-amber-500 px-4 py-2 text-sm font-semibold text-ink lg:top-0"
          >
            <WifiOff size={16} />
            Sem conexão com o servidor SIGMOL. Tentando reconectar… Alterações feitas agora não serão salvas.
          </div>
        )}
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
