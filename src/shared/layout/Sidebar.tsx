import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, Database, History, House, LogOut, RotateCcw, ShieldCheck, UserRound, Users } from 'lucide-react';
import { useAuth, useCurrentUser } from '@/app/auth/AuthProvider';
import { NAV_AREAS, type AreaId } from '@/app/navigation';
import { ROLE_LABEL } from '@/domain/auth';
import { getServerHealth, resetDatabase } from '@/services/database';
import { cn } from '@/shared/lib/cn';
import { readStorage, writeStorage } from '@/shared/lib/storage';
import { ConfirmDialog } from '@/shared/ui/Modal';
import { BrandMark } from './BrandMark';

const STORAGE_KEY = 'sigmol:sidebar-open-areas';

const ADMIN_LINKS = [
  { to: '/admin/usuarios', label: 'Usuários e acessos', icon: Users },
  { to: '/admin/auditoria', label: 'Auditoria', icon: History },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const user = useCurrentUser();
  const { logout } = useAuth();
  const isAdmin = user.role === 'admin';
  const activeArea = NAV_AREAS.find((a) => a.items.some((i) => pathname.startsWith(i.path)))?.id;

  const [openAreas, setOpenAreas] = useState<AreaId[]>(
    () => readStorage<AreaId[]>(STORAGE_KEY) ?? ['comercial', 'operacional', 'financeiro', 'estrategico'],
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetEnabled, setResetEnabled] = useState(false);

  useEffect(() => {
    getServerHealth().then(
      (h) => setResetEnabled(h.resetEnabled),
      () => setResetEnabled(false),
    );
  }, []);

  // Garante que a área da rota ativa esteja sempre aberta.
  useEffect(() => {
    if (activeArea) {
      setOpenAreas((prev) => (prev.includes(activeArea) ? prev : [...prev, activeArea]));
    }
  }, [activeArea]);

  useEffect(() => writeStorage(STORAGE_KEY, openAreas), [openAreas]);

  const toggle = (id: AreaId) =>
    setOpenAreas((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));

  return (
    <div className="flex h-full flex-col bg-ink text-slate-300">
      <div className="px-5 pb-5 pt-6">
        <BrandMark />
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label="Navegação principal">
        <NavLink
          to="/"
          end
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm font-semibold transition-colors',
              isActive ? 'bg-brand-gradient text-white shadow-lg shadow-primary/20' : 'text-slate-200 hover:bg-white/5',
            )
          }
        >
          <House size={16} />
          Início
        </NavLink>

        {NAV_AREAS.map((area) => {
          const open = openAreas.includes(area.id);
          const AreaIcon = area.icon;
          const activeCount = area.items.filter((i) => i.status === 'ativo').length;
          return (
            <div key={area.id} className="pt-2">
              <button
                type="button"
                onClick={() => toggle(area.id)}
                aria-expanded={open}
                className={cn(
                  'group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/5',
                  activeArea === area.id && 'bg-white/[0.03]',
                )}
              >
                <AreaIcon size={16} className={area.accentClass} />
                <span className="flex-1 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 group-hover:text-slate-200">
                  {area.label}
                </span>
                {activeCount === 0 && (
                  <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Roadmap
                  </span>
                )}
                <ChevronDown
                  size={14}
                  className={cn('text-slate-500 transition-transform', open ? 'rotate-0' : '-rotate-90')}
                />
              </button>

              {open && (
                <ul className="mt-1 space-y-0.5">
                  {area.items.map((item) => {
                    const ItemIcon = item.icon;
                    const planned = item.status === 'planejado';
                    return (
                      <li key={item.id}>
                        <NavLink
                          to={item.path}
                          onClick={onNavigate}
                          className={({ isActive }) =>
                            cn(
                              'relative flex items-center gap-3 rounded-lg py-2 pl-4 pr-2.5 text-sm transition-colors',
                              isActive
                                ? 'bg-white/10 font-semibold text-white'
                                : planned
                                  ? 'text-slate-500 hover:bg-white/5 hover:text-slate-300'
                                  : 'text-slate-300 hover:bg-white/5 hover:text-white',
                            )
                          }
                        >
                          {({ isActive }) => (
                            <>
                              {isActive && (
                                <span
                                  className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-primary"
                                  aria-hidden
                                />
                              )}
                              <ItemIcon size={16} className={cn('shrink-0', isActive && 'text-primary')} />
                              <span className="min-w-0 flex-1 truncate">{item.label}</span>
                              {planned && (
                                <span className="shrink-0 rounded-full border border-white/10 px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-slate-500">
                                  Em breve
                                </span>
                              )}
                            </>
                          )}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}

        {isAdmin && (
          <div className="pt-2">
            <p className="flex items-center gap-2.5 px-2.5 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
              <ShieldCheck size={16} className="text-primary" /> Administração
            </p>
            <ul className="mt-1 space-y-0.5">
              {ADMIN_LINKS.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-lg py-2 pl-4 pr-2.5 text-sm transition-colors',
                        isActive ? 'bg-white/10 font-semibold text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white',
                      )
                    }
                  >
                    <Icon size={16} className="shrink-0" />
                    <span className="truncate">{label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        )}
      </nav>

      <div className="border-t border-white/5 px-3 pt-3">
        <div className="flex items-center gap-2 rounded-xl bg-white/[0.04] p-2">
          <NavLink
            to="/conta"
            onClick={onNavigate}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 hover:bg-white/5"
            title="Minha conta"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-sm font-black text-white">
              {(user.fullName || user.username).slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold text-white">{user.fullName || user.username}</span>
              <span className="flex items-center gap-1 text-[11px] text-slate-400">
                {isAdmin ? <ShieldCheck size={11} className="text-primary" /> : <UserRound size={11} />}
                {ROLE_LABEL[user.role]}
              </span>
            </span>
          </NavLink>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
            title="Sair do sistema"
            aria-label="Sair do sistema"
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>

      <div className="px-4 py-3">
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <Database size={13} className="text-secondary" />
          <span className="flex-1">Banco PostgreSQL · servidor</span>
          {resetEnabled && isAdmin && (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex items-center gap-1 rounded px-1.5 py-1 text-slate-500 hover:bg-white/5 hover:text-slate-200"
              title="Restaurar dados de exemplo"
            >
              <RotateCcw size={12} /> Reset
            </button>
          )}
        </div>
        <p className="mt-1 text-[10px] text-slate-600">SIGMOL v0.1 · Módulo Comercial</p>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Restaurar dados de exemplo?"
        message={
          <>
            Todos os orçamentos, materiais e configurações salvos <strong>no banco de dados do servidor</strong> (em
            todos os computadores) serão apagados e substituídos pelos dados iniciais (4 materiais, parâmetros padrão e
            2 orçamentos de exemplo). Esta ação não pode ser desfeita.
          </>
        }
        confirmLabel="Apagar e restaurar"
        loading={resetting}
        onClose={() => setConfirmReset(false)}
        onConfirm={async () => {
          setResetting(true);
          try {
            await resetDatabase();
          } catch (err) {
            setResetting(false);
            window.alert(err instanceof Error ? err.message : 'Falha ao restaurar os dados.');
            return;
          }
          try {
            window.localStorage.removeItem('sigmol:simulator-draft');
          } catch {
            /* ignora */
          }
          window.location.reload();
        }}
      />
    </div>
  );
}
