import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, Database, Layers, Rocket, Sparkles } from 'lucide-react';
import { QUOTE_STATUS } from '@/domain/quoteStatus';
import { useMaterials, useQuotes } from '@/services/database/hooks';
import { formatCurrency } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/Badge';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { DashboardPreview, ProductionKanbanPreview } from './previews';
import type { PlannedModule } from './types';

export function FutureModulePage({ module }: { module: PlannedModule }) {
  const quotes = useQuotes();
  const materials = useMaterials({ includeInactive: true });

  const data = useMemo(() => {
    const list = quotes ?? [];
    const won = list.filter((q) => QUOTE_STATUS[q.status].isWon);
    return {
      quotes: list.length,
      won: won.length,
      total: list.reduce((s, q) => s + q.result.pricing.finalPrice, 0),
      materials: materials?.length ?? 0,
    };
  }, [quotes, materials]);

  const Icon = module.icon;

  return (
    <>
      <PageHeader
        area={module.areaLabel}
        title={module.title}
        icon={Icon}
        badge={
          <>
            <Badge tone="primary" dot>
              Módulo Planejado
            </Badge>
            <Badge tone="neutral">{module.phase}</Badge>
          </>
        }
        description={module.summary}
      />

      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl bg-ink p-6 text-white shadow-lift sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-40 h-64 w-64 rounded-full bg-secondary/25 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-secondary">
              <Rocket size={14} /> Visão de módulo futuro
            </p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{module.title}</h2>
            <p className="mt-2 max-w-xl text-sm text-slate-300">
              Este módulo já tem lugar reservado na arquitetura do SIGMOL (rota <code className="text-slate-200">{module.path}</code>).
              Ele nascerá conectado aos dados que o Módulo Comercial já está gerando hoje — nada será redigitado.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                to="/comercial/simulador"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white shadow-sm shadow-primary/20 transition-colors hover:bg-primary-hover"
              >
                <Calculator size={16} /> Gerar dados no Simulador
              </Link>
            </div>
          </div>
          <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">
              <Database size={14} className="text-secondary" /> Dados já coletados neste navegador
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <dt className="text-[11px] text-slate-400">Orçamentos</dt>
                <dd className="text-2xl font-extrabold tabular-nums">{data.quotes}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">Vendas ganhas</dt>
                <dd className="text-2xl font-extrabold tabular-nums">{data.won}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">Total orçado</dt>
                <dd className="text-lg font-bold tabular-nums">{formatCurrency(data.total)}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">Materiais</dt>
                <dd className="text-lg font-bold tabular-nums">{data.materials}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Funcionalidades */}
      <h3 className="mb-3 mt-8 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-muted">
        <Sparkles size={15} className="text-primary" /> O que entrará neste módulo
      </h3>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {module.features.map((f) => {
          const FIcon = f.icon;
          return (
            <Card key={f.title} className="p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary">
                <FIcon size={19} />
              </span>
              <p className="mt-3 font-semibold text-ink">{f.title}</p>
              <p className="mt-1 text-sm text-ink-muted">{f.description}</p>
            </Card>
          );
        })}
      </div>

      {/* Prévia */}
      {module.preview && (
        <div className="mt-8">
          {module.preview === 'dashboard' && <DashboardPreview />}
          {module.preview === 'kanban' && <ProductionKanbanPreview />}
        </div>
      )}

      {/* Conexões */}
      <Card className="mt-8">
        <CardHeader
          icon={Layers}
          tone="secondary"
          title="Como se conecta ao que já existe"
          description="Fluxo de dados entre os módulos ativos e este módulo planejado."
        />
        <CardBody>
          <ul className="space-y-3">
            {module.connections.map((c) => (
              <li key={c.source + c.data} className="grid items-center gap-3 md:grid-cols-[220px_32px_1fr]">
                <span className="rounded-lg bg-secondary-50 px-3 py-2 text-sm font-semibold text-secondary-700 ring-1 ring-secondary-200">
                  {c.source}
                </span>
                <ArrowRight size={18} className="hidden text-ink-muted md:block" />
                <span className="rounded-lg bg-surface-muted px-3 py-2 text-sm text-ink ring-1 ring-surface-border">
                  {c.data}
                </span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </>
  );
}
