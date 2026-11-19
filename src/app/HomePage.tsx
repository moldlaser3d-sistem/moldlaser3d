import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { NAV_AREAS, type AreaId } from '@/app/navigation';
import { cn } from '@/shared/lib/cn';
import { MoldlaserSymbol, MoldlaserWordmark } from '@/shared/layout/MoldlaserSymbol';

/** Cores de cada área (classes completas para o Tailwind detectar). */
const AREA_STYLE: Record<AreaId, { bar: string; chip: string; iconBox: string; hover: string }> = {
  comercial: {
    bar: 'bg-primary',
    chip: 'bg-primary-50 text-primary',
    iconBox: 'bg-primary-50 text-primary group-hover:bg-primary group-hover:text-white',
    hover: 'hover:border-primary-200',
  },
  operacional: {
    bar: 'bg-secondary',
    chip: 'bg-secondary-50 text-secondary-700',
    iconBox: 'bg-secondary-50 text-secondary-700 group-hover:bg-secondary group-hover:text-white',
    hover: 'hover:border-secondary-200',
  },
  financeiro: {
    bar: 'bg-accent',
    chip: 'bg-accent-50 text-accent-700',
    iconBox: 'bg-accent-50 text-accent-700 group-hover:bg-accent group-hover:text-white',
    hover: 'hover:border-accent-200',
  },
  estrategico: {
    bar: 'bg-violet-500',
    chip: 'bg-violet-50 text-violet-600',
    iconBox: 'bg-violet-50 text-violet-600 group-hover:bg-violet-500 group-hover:text-white',
    hover: 'hover:border-violet-200',
  },
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function HomePage() {
  const allItems = NAV_AREAS.flatMap((a) => a.items);
  const activeCount = allItems.filter((i) => i.status === 'ativo').length;

  return (
    <>
      {/* Boas-vindas */}
      <section className="relative mb-8 overflow-hidden rounded-2xl border border-surface-border bg-white shadow-card">
        <div className="h-1.5 bg-brand-gradient" aria-hidden />
        <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
          <span className="h-20 w-20 shrink-0 sm:h-24 sm:w-24">
            <MoldlaserSymbol />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">{greeting()} · Início</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              SIGMOL · <MoldlaserWordmark />
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-ink-muted">
              Sistema de Gestão Integrada. Escolha um aplicativo abaixo — eles estão organizados pelas quatro áreas da
              empresa.
            </p>
          </div>
          <div className="flex gap-3 sm:flex-col sm:text-right">
            <div className="rounded-xl bg-surface-muted px-4 py-2.5">
              <p className="text-2xl font-extrabold tabular-nums text-ink">{activeCount}</p>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Apps ativos</p>
            </div>
            <div className="rounded-xl bg-surface-muted px-4 py-2.5">
              <p className="text-2xl font-extrabold tabular-nums text-ink">{allItems.length - activeCount}</p>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Em breve</p>
            </div>
          </div>
        </div>
      </section>

      {/* Áreas e aplicativos */}
      <div className="space-y-8">
        {NAV_AREAS.map((area) => {
          const style = AREA_STYLE[area.id];
          const AreaIcon = area.icon;
          return (
            <section key={area.id} aria-labelledby={`area-${area.id}`}>
              <div className="mb-3 flex items-center gap-3">
                <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg', style.chip)}>
                  <AreaIcon size={18} />
                </span>
                <div className="min-w-0">
                  <h2 id={`area-${area.id}`} className="text-lg font-extrabold tracking-tight text-ink">
                    {area.label}
                  </h2>
                  <p className="text-xs text-ink-muted">{area.description}</p>
                </div>
              </div>

              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {area.items.map((item) => {
                  const Icon = item.icon;
                  const planned = item.status === 'planejado';
                  return (
                    <li key={item.id}>
                      <Link
                        to={item.path}
                        className={cn(
                          'group relative flex h-full flex-col overflow-hidden rounded-xl border border-surface-border bg-white p-4 shadow-card transition',
                          'hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          style.hover,
                          planned && 'bg-white/70',
                        )}
                      >
                        <span className={cn('absolute inset-x-0 top-0 h-1', style.bar, planned && 'opacity-30')} aria-hidden />
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={cn(
                              'flex h-11 w-11 items-center justify-center rounded-xl transition-colors',
                              planned ? 'bg-slate-100 text-slate-400' : style.iconBox,
                            )}
                          >
                            <Icon size={22} />
                          </span>
                          {planned ? (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              Em breve
                            </span>
                          ) : (
                            <ArrowRight
                              size={18}
                              className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-ink"
                            />
                          )}
                        </div>
                        <p className={cn('mt-3 font-bold leading-snug', planned ? 'text-slate-500' : 'text-ink')}>
                          {item.label}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">{item.description}</p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
