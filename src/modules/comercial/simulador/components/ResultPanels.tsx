import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChartColumn,
  CircleCheck,
  CircleX,
  Info,
  ScanLine,
  Scale,
  Settings,
  TriangleExclamationPoint,
} from 'lucide-react';
import type { MarginStatus, PricingResult, PricingWarning } from '@/domain/types';
import { cn } from '@/shared/lib/cn';
import {
  formatCostPerCm2,
  formatCurrency,
  formatMinutes,
  formatNumber,
  formatPercent,
  formatPreciseCurrency,
} from '@/shared/lib/format';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { QuoteXRay } from '../../shared/QuoteXRay';

export const MARGIN_STYLE: Record<MarginStatus, { label: string; text: string; bg: string; ring: string }> = {
  saudavel: { label: 'Margem saudável', text: 'text-emerald-700', bg: 'bg-emerald-50', ring: 'ring-emerald-200' },
  baixa: { label: 'Margem baixa', text: 'text-accent-700', bg: 'bg-accent-50', ring: 'ring-accent-200' },
  prejuizo: { label: 'Prejuízo', text: 'text-red-700', bg: 'bg-red-50', ring: 'ring-red-200' },
};

/* ------------------------------------------------------------------ */

export function WarningsList({ warnings }: { warnings: PricingWarning[] }) {
  if (warnings.length === 0) return null;
  const styles = {
    error: { icon: CircleX, className: 'bg-red-50 text-red-800 ring-red-200' },
    warning: { icon: TriangleExclamationPoint, className: 'bg-accent-50 text-accent-700 ring-accent-200' },
    info: { icon: Info, className: 'bg-secondary-50 text-secondary-700 ring-secondary-200' },
  } as const;
  return (
    <ul className="space-y-2">
      {warnings.map((w, i) => {
        const { icon: Icon, className } = styles[w.severity];
        return (
          <li key={`${w.code}-${i}`} className={cn('flex items-start gap-2 rounded-lg px-3 py-2 text-xs ring-1', className)}>
            <Icon size={14} className="mt-0.5 shrink-0" />
            <span className="font-medium">{w.message}</span>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */

export function XRayCard({ result }: { result: PricingResult }) {
  const { costs, time, machineCost, layers } = result;
  return (
    <Card>
      <CardHeader
        icon={ScanLine}
        tone="primary"
        title="Raio-X do Orçamento"
        description="Para onde vai cada real do preço final."
      />
      <CardBody className="space-y-5">
        <QuoteXRay result={result} />

        <details className="group rounded-lg bg-surface-muted ring-1 ring-surface-border">
          <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-xs font-bold uppercase tracking-wide text-ink-muted">
            Memória de cálculo dos custos
            <ArrowRight size={14} className="transition-transform group-open:rotate-90" />
          </summary>
          <dl className="space-y-2 border-t border-surface-border px-3 py-3 text-xs">
            {layers.map((l) => (
              <div key={l.index} className="flex justify-between gap-3">
                <dt className="text-ink-muted">
                  {l.materialName}: {formatNumber(l.areaPerPieceCm2, 1)} cm² +perda = {formatNumber(l.areaWithWastePerPieceCm2, 1)}{' '}
                  cm² × {formatCostPerCm2(l.costPerCm2)} × {result.quantity} pç
                  <span className="block text-[11px] text-slate-400">≈ {formatNumber(l.sheetsEstimate, 2)} chapa(s)</span>
                </dt>
                <dd className="shrink-0 font-semibold tabular-nums text-ink">{formatCurrency(l.totalCost)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">
                Máquina: {formatMinutes(time.machineMinutes)} × {formatPreciseCurrency(machineCost.effectivePerMinute)}/min
                {machineCost.isOverridden && ' (manual)'}
              </dt>
              <dd className="shrink-0 font-semibold tabular-nums text-ink">{formatCurrency(costs.machine)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Mão de obra (setup + acabamento): {formatMinutes(time.laborMinutes)}</dt>
              <dd className="shrink-0 font-semibold tabular-nums text-ink">{formatCurrency(costs.labor)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Insumos extras do pedido</dt>
              <dd className="shrink-0 font-semibold tabular-nums text-ink">{formatCurrency(costs.extras)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-surface-border pt-2">
              <dt className="font-bold text-ink">Custo total de produção</dt>
              <dd className="shrink-0 font-bold tabular-nums text-ink">{formatCurrency(costs.production)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Custo unitário</dt>
              <dd className="shrink-0 tabular-nums text-ink">{formatCurrency(costs.productionPerUnit)}</dd>
            </div>
          </dl>
        </details>
      </CardBody>
    </Card>
  );
}

/* ------------------------------------------------------------------ */

export function MarkupComparisonCard({ result }: { result: PricingResult }) {
  const { markup, costs, outcome } = result;
  const options = [
    {
      mode: 'divisor' as const,
      title: 'Markup Divisor',
      formula: markup.divisor
        ? `${formatCurrency(costs.production)} ÷ ${formatNumber(markup.divisor, 4)}`
        : 'Divisor inválido',
      detail: markup.divisorAsMultiplier
        ? `equivale a ×${formatNumber(markup.divisorAsMultiplier, 3)}`
        : 'Taxas + margem ≥ 100%',
      price: markup.priceByDivisor,
    },
    {
      mode: 'multiplicador' as const,
      title: 'Markup Multiplicador',
      formula: `${formatCurrency(costs.production)} × ${formatNumber(markup.multiplier, 2)}`,
      detail: `margem implícita ${formatPercent(
        markup.priceByMultiplier > 0
          ? ((markup.priceByMultiplier - costs.production - markup.priceByMultiplier * (markup.variableExpensesPercent / 100)) /
              markup.priceByMultiplier) *
              100
          : 0,
      )}`,
      price: markup.priceByMultiplier,
    },
  ];

  return (
    <Card>
      <CardHeader
        icon={Scale}
        tone="accent"
        title="Comparativo de Markup"
        description={`Despesas variáveis: ${formatPercent(markup.variableExpensesPercent, 2)} (DAS + taxas)`}
        actions={
          <Link
            to="/financeiro/markup"
            className="flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-primary"
          >
            <Settings size={13} /> Regras
          </Link>
        }
      />
      <CardBody className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {options.map((opt) => {
            const applied = markup.appliedMode === opt.mode;
            return (
              <div
                key={opt.mode}
                className={cn(
                  'rounded-lg p-3 ring-1',
                  applied ? 'bg-accent-50/60 ring-accent-200' : 'bg-surface-muted ring-surface-border',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{opt.title}</p>
                  {applied && (
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-accent-700">
                      <CircleCheck size={12} /> Aplicado
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-lg font-extrabold tabular-nums text-ink">
                  {opt.price !== null ? formatCurrency(opt.price) : '—'}
                </p>
                <p className="text-[11px] tabular-nums text-ink-muted">{opt.formula}</p>
                <p className="text-[11px] text-ink-muted">{opt.detail}</p>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between rounded-lg bg-ink px-3 py-2.5 text-xs text-slate-300">
          <span className="flex items-center gap-1.5">
            <ChartColumn size={14} className="text-accent" /> Markup efetivo final (preço ÷ custo)
          </span>
          <span className="text-sm font-bold tabular-nums text-white">×{formatNumber(outcome.effectiveMultiplier, 2)}</span>
        </div>
      </CardBody>
    </Card>
  );
}
