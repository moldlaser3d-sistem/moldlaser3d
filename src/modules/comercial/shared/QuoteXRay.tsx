import type { BreakdownKey, PricingResult } from '@/domain/types';
import { cn } from '@/shared/lib/cn';
import { formatCurrency, formatPercent } from '@/shared/lib/format';

export const SLICE_COLORS: Record<BreakdownKey, string> = {
  material: '#00B4D8',
  maquina: '#334155',
  insumos: '#94A3B8',
  impostos: '#F77F00',
  lucro: '#E60067',
};

/**
 * Raio-X Transparente do Orçamento: barra empilhada mostrando para onde vai
 * cada real do preço final (matéria-prima, máquina+setup, insumos, impostos e lucro).
 */
export function QuoteXRay({ result, compact }: { result: PricingResult; compact?: boolean }) {
  const { breakdown, pricing } = result;
  const positives = breakdown.filter((s) => s.value > 0);
  const loss = breakdown.find((s) => s.key === 'lucro' && s.value < 0);
  const scale = Math.max(
    pricing.finalPrice,
    positives.reduce((sum, s) => sum + s.value, 0),
  );
  const pricePosition = scale > 0 ? (pricing.finalPrice / scale) * 100 : 100;

  return (
    <div>
      <div className="relative">
        <div className={cn('flex w-full overflow-hidden rounded-lg bg-slate-100', compact ? 'h-3' : 'h-9')}>
          {positives.map((slice) => (
            <div
              key={slice.key}
              className="flex h-full items-center justify-center overflow-hidden text-[11px] font-bold text-white transition-all duration-300"
              style={{ width: `${(slice.value / scale) * 100}%`, backgroundColor: SLICE_COLORS[slice.key] }}
              title={`${slice.label}: ${formatCurrency(slice.value)}`}
            >
              {!compact && slice.value / scale > 0.09 && formatPercent(slice.percent, 0)}
            </div>
          ))}
        </div>
        {loss && (
          <div
            className="absolute -bottom-1 -top-1 w-0.5 bg-red-600"
            style={{ left: `${pricePosition}%` }}
            title="Preço final: custos acima desta linha são prejuízo"
          >
            {!compact && (
              <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-red-600 px-1.5 text-[10px] font-bold text-white">
                Preço final
              </span>
            )}
          </div>
        )}
      </div>

      {!compact && (
        <ul className="mt-4 divide-y divide-surface-border">
          {breakdown.map((slice) => {
            const negative = slice.value < 0;
            return (
              <li key={slice.key} className="flex items-center gap-3 py-2 text-sm">
                <span
                  className={cn('h-3 w-3 shrink-0 rounded-sm', negative && 'bg-hatched')}
                  style={negative ? undefined : { backgroundColor: SLICE_COLORS[slice.key] }}
                />
                <span className={cn('flex-1', slice.key === 'lucro' ? 'font-semibold text-ink' : 'text-ink-muted')}>
                  {slice.key === 'lucro' ? (negative ? 'Prejuízo' : 'Lucro líquido real') : slice.label}
                </span>
                <span
                  className={cn(
                    'font-semibold tabular-nums',
                    slice.key === 'lucro' && (negative ? 'text-red-600' : 'text-primary'),
                  )}
                >
                  {formatCurrency(slice.value)}
                </span>
                <span className="w-14 text-right text-xs tabular-nums text-ink-muted">
                  {formatPercent(slice.percent, 1)}
                </span>
              </li>
            );
          })}
          <li className="flex items-center gap-3 pt-2.5 text-sm">
            <span className="h-3 w-3 shrink-0" />
            <span className="flex-1 font-bold text-ink">Preço final</span>
            <span className="font-extrabold tabular-nums text-ink">{formatCurrency(pricing.finalPrice)}</span>
            <span className="w-14 text-right text-xs font-semibold tabular-nums text-ink-muted">100%</span>
          </li>
        </ul>
      )}
    </div>
  );
}
