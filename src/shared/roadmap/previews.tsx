import { useMemo, type ReactNode } from 'react';
import { CircleDollarSign, Eye, Gauge, Percent, Receipt } from 'lucide-react';
import { QUOTE_STATUS } from '@/domain/quoteStatus';
import type { QuoteStatus } from '@/domain/types';
import { useQuotes } from '@/services/database/hooks';
import { cn } from '@/shared/lib/cn';
import { formatCurrency, formatPercent } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/Badge';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';

function PreviewFrame({ title, children, live }: { title: string; children: ReactNode; live?: boolean }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader
        icon={Eye}
        tone="neutral"
        title={title}
        description={
          live
            ? 'Indicadores calculados com os orçamentos reais já salvos; gráficos com dados ilustrativos.'
            : 'Mockup visual com dados ilustrativos.'
        }
        actions={<Badge tone="accent">Prévia</Badge>}
      />
      <div className="relative">{children}</div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard Executivo                                                  */
/* ------------------------------------------------------------------ */

const MONTHLY = [
  { m: 'Jun', v: 3200 },
  { m: 'Jul', v: 4100 },
  { m: 'Ago', v: 3800 },
  { m: 'Set', v: 5200 },
  { m: 'Out', v: 6100 },
  { m: 'Nov', v: 5600 },
];

const ABC = [
  { name: 'Topos de bolo', v: 4800 },
  { name: 'Chaveiros', v: 3600 },
  { name: 'Placas de sinalização', v: 2400 },
  { name: 'Displays QR Code', v: 1500 },
  { name: 'Lembrancinhas MDF', v: 900 },
  { name: 'Letreiros', v: 600 },
  { name: 'Brindes diversos', v: 300 },
];

export function DashboardPreview() {
  const quotes = useQuotes();
  const kpi = useMemo(() => {
    const list = quotes ?? [];
    const won = list.filter((q) => QUOTE_STATUS[q.status].isWon);
    const revenue = won.reduce((s, q) => s + q.result.pricing.finalPrice, 0);
    const profit = won.reduce((s, q) => s + q.result.outcome.netProfit, 0);
    return {
      revenue,
      ticket: won.length ? revenue / won.length : 0,
      margin: revenue > 0 ? (profit / revenue) * 100 : 0,
      conversion: list.length ? (won.length / list.length) * 100 : 0,
    };
  }, [quotes]);

  const max = Math.max(...MONTHLY.map((d) => d.v));
  const abcTotal = ABC.reduce((s, d) => s + d.v, 0);
  let cumulative = 0;
  const abc = ABC.map((d) => {
    cumulative += d.v;
    const cum = (cumulative / abcTotal) * 100;
    return { ...d, share: (d.v / abcTotal) * 100, cum, cls: cum <= 80 ? 'A' : cum <= 95 ? 'B' : 'C' };
  });
  const abcColor = { A: '#E60067', B: '#00B4D8', C: '#94A3B8' } as const;

  const tiles = [
    { label: 'Faturamento (ganhos)', value: formatCurrency(kpi.revenue), icon: Receipt, tone: 'text-secondary-700 bg-secondary-50' },
    { label: 'Ticket médio', value: formatCurrency(kpi.ticket), icon: CircleDollarSign, tone: 'text-accent-700 bg-accent-50' },
    { label: 'Margem líquida média', value: formatPercent(kpi.margin), icon: Gauge, tone: 'text-emerald-700 bg-emerald-50' },
    { label: 'Conversão', value: formatPercent(kpi.conversion), icon: Percent, tone: 'text-primary bg-primary-50' },
  ];

  return (
    <PreviewFrame title="Prévia do Dashboard Executivo" live>
      <CardBody className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map((t) => {
            const TIcon = t.icon;
            return (
              <div key={t.label} className="rounded-xl p-4 ring-1 ring-surface-border">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase text-ink-muted">{t.label}</p>
                  <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg', t.tone)}>
                    <TIcon size={14} />
                  </span>
                </div>
                <p className="mt-1 text-xl font-extrabold tabular-nums text-ink">{t.value}</p>
                <p className="text-[11px] text-emerald-600">dados reais</p>
              </div>
            );
          })}
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Faturamento mensal */}
          <div className="rounded-xl p-4 ring-1 ring-surface-border">
            <p className="text-sm font-semibold text-ink">Faturamento mensal</p>
            <p className="text-xs text-ink-muted">Ilustrativo · últimos 6 meses</p>
            <div className="mt-4 flex h-44 items-end gap-3">
              {MONTHLY.map((d, i) => (
                <div key={d.m} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="text-[10px] font-semibold tabular-nums text-ink-muted">
                    {(d.v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k
                  </span>
                  <div
                    className={cn('w-full rounded-t-md', i === MONTHLY.length - 1 ? 'bg-primary' : 'bg-primary/35')}
                    style={{ height: `${(d.v / max) * 120}px` }}
                  />
                  <span className="text-[11px] text-ink-muted">{d.m}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Curva ABC */}
          <div className="rounded-xl p-4 ring-1 ring-surface-border">
            <p className="text-sm font-semibold text-ink">Curva ABC de produtos</p>
            <p className="text-xs text-ink-muted">Ilustrativo · participação no faturamento</p>
            <ul className="mt-3 space-y-1.5">
              {abc.map((d) => (
                <li key={d.name} className="grid grid-cols-[18px_1fr_44px] items-center gap-2 text-xs">
                  <span
                    className="flex h-[18px] w-[18px] items-center justify-center rounded text-[10px] font-bold text-white"
                    style={{ backgroundColor: abcColor[d.cls as keyof typeof abcColor] }}
                  >
                    {d.cls}
                  </span>
                  <div className="relative h-5 overflow-hidden rounded bg-slate-100">
                    <div
                      className="h-full rounded"
                      style={{ width: `${d.share * 2.4}%`, backgroundColor: abcColor[d.cls as keyof typeof abcColor], opacity: 0.3 }}
                    />
                    <span className="absolute inset-y-0 left-2 flex items-center font-medium text-ink">{d.name}</span>
                  </div>
                  <span className="text-right tabular-nums text-ink-muted">{formatPercent(d.cum, 0)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-ink-muted">
              Classe A ≈ 80% do faturamento · B até 95% · C o restante (percentual acumulado à direita).
            </p>
          </div>
        </div>
      </CardBody>
    </PreviewFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Fila de produção (Kanban)                                            */
/* ------------------------------------------------------------------ */

export function ProductionKanbanPreview() {
  const quotes = useQuotes();
  const columns: Array<{ status: QuoteStatus | 'fila'; label: string }> = [
    { status: 'aprovado', label: 'Aprovado → aguardando corte' },
    { status: 'fila', label: 'Na mesa do laser' },
    { status: 'em_producao', label: 'Acabamento / montagem' },
    { status: 'concluido', label: 'Pronto para entrega' },
  ];

  return (
    <PreviewFrame title="Prévia da Fila de Produção" live>
      <div className="grid gap-3 overflow-x-auto p-5 md:grid-cols-4">
        {columns.map((col) => {
          const items = (quotes ?? []).filter((q) => q.status === col.status);
          return (
            <div key={col.status} className="min-w-[200px] rounded-xl bg-surface-muted p-3 ring-1 ring-surface-border">
              <p className="mb-2 flex items-center justify-between text-xs font-bold uppercase text-ink-muted">
                {col.label}
                <span className="rounded-full bg-white px-1.5 text-[10px] ring-1 ring-surface-border">{items.length}</span>
              </p>
              <div className="space-y-2">
                {items.length === 0 && (
                  <p className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-[11px] text-ink-muted">
                    {col.status === 'fila' ? 'Integração com o software de corte' : 'Nenhum job'}
                  </p>
                )}
                {items.slice(0, 4).map((q) => (
                  <div key={q.id} className="rounded-lg bg-white p-2.5 shadow-card ring-1 ring-surface-border">
                    <p className="text-[11px] font-bold text-ink-muted">#{q.code}</p>
                    <p className="truncate text-sm font-semibold text-ink">{q.projectName || q.client.name}</p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {q.result.quantity} pç · {Math.round(q.result.time.machineMinutes)} min de laser
                    </p>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </PreviewFrame>
  );
}
