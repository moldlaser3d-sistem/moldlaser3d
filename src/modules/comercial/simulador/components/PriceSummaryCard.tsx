import { useState } from 'react';
import { ChevronDown, Copy, MessageCircle, Save, TrendingDown, TrendingUp } from 'lucide-react';
import type { PricingResult } from '@/domain/types';
import { cn } from '@/shared/lib/cn';
import { formatCurrency, formatNumber, formatPercent } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { NumberInput } from '@/shared/ui/Form';
import { MARGIN_STYLE, WarningsList } from './ResultPanels';

export function PriceSummaryCard({
  result,
  canSave,
  editingCode,
  isDirty,
  saving,
  sending,
  message,
  onSave,
  onSaveAsNew,
  onWhatsApp,
  onCopy,
}: {
  result: PricingResult;
  /** Falso quando há erros de entrada (material, dimensões, quantidade). */
  canSave: boolean;
  editingCode: string | null;
  isDirty: boolean;
  saving: boolean;
  sending: boolean;
  message: string;
  onSave: () => void;
  onSaveAsNew: () => void;
  onWhatsApp: () => void;
  onCopy: () => void;
}) {
  const [showMessage, setShowMessage] = useState(false);
  const { pricing, outcome, costs, quantity } = result;
  const margin = MARGIN_STYLE[outcome.marginStatus];

  return (
    <Card className="overflow-hidden">
      <div className="h-1.5 bg-brand-gradient" />
      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">Preço total do lote</p>
            <p className="mt-1 text-4xl font-black tracking-tight text-ink tabular-nums">
              {formatCurrency(pricing.finalPrice)}
            </p>
            <p className="mt-1 text-sm text-ink-muted tabular-nums">
              {quantity} {quantity === 1 ? 'peça' : 'peças'} ×{' '}
              <span className="font-semibold text-ink">{formatCurrency(pricing.unitPrice)}</span> / unidade
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold ring-1', margin.bg, margin.text, margin.ring)}>
              {margin.label}
            </span>
            {pricing.minimumApplied && <Badge tone="accent">Pedido mínimo aplicado</Badge>}
            {pricing.discountPercent > 0 && (
              <Badge tone="secondary">Desconto {formatNumber(pricing.discountPercent, 1)}%</Badge>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-lg bg-surface-muted p-3 ring-1 ring-surface-border">
            <p className="text-[11px] font-semibold uppercase text-ink-muted">Custo produção</p>
            <p className="mt-0.5 font-bold tabular-nums text-ink">{formatCurrency(costs.production)}</p>
          </div>
          <div className="rounded-lg bg-surface-muted p-3 ring-1 ring-surface-border">
            <p className="text-[11px] font-semibold uppercase text-ink-muted">Impostos/taxas</p>
            <p className="mt-0.5 font-bold tabular-nums text-ink">{formatCurrency(outcome.taxes)}</p>
          </div>
          <div className={cn('rounded-lg p-3 ring-1', margin.bg, margin.ring)}>
            <p className={cn('text-[11px] font-semibold uppercase', margin.text)}>Lucro líquido</p>
            <p className={cn('mt-0.5 font-extrabold tabular-nums', margin.text)}>{formatCurrency(outcome.netProfit)}</p>
            <p className={cn('text-[11px] font-semibold tabular-nums', margin.text)}>
              {formatPercent(outcome.netMarginPercent)}
            </p>
          </div>
        </div>

        {result.warnings.length > 0 && (
          <div className="mt-4">
            <WarningsList warnings={result.warnings} />
          </div>
        )}

        <div className="mt-5 space-y-2">
          <Button
            icon={Save}
            onClick={onSave}
            loading={saving}
            disabled={!canSave || (Boolean(editingCode) && !isDirty)}
            className="w-full"
            size="lg"
          >
            {editingCode ? (isDirty ? `Atualizar ${editingCode}` : `${editingCode} salvo`) : 'Salvar no banco de dados'}
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="whatsapp"
              icon={MessageCircle}
              onClick={onWhatsApp}
              loading={sending}
              className="min-w-[200px] flex-1 whitespace-nowrap"
            >
              Enviar via WhatsApp
            </Button>
            <Button variant="outline" icon={Copy} onClick={onCopy} className="flex-1 whitespace-nowrap sm:flex-none">
              Copiar texto
            </Button>
          </div>
        </div>
        {editingCode && (
          <button
            type="button"
            onClick={onSaveAsNew}
            className="mt-2 w-full text-center text-xs font-semibold text-ink-muted hover:text-primary"
          >
            Salvar como novo orçamento
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowMessage((v) => !v)}
          className="mt-4 flex w-full items-center justify-between rounded-lg px-1 text-xs font-bold uppercase tracking-wide text-ink-muted hover:text-ink"
        >
          Prévia da mensagem ao cliente
          <ChevronDown size={14} className={cn('transition-transform', showMessage && 'rotate-180')} />
        </button>
        {showMessage && (
          <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-emerald-50/60 p-3 font-sans text-xs leading-relaxed text-ink ring-1 ring-emerald-100">
            {message}
          </pre>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */

export function DiscountCard({
  result,
  discount,
  onChange,
  alertMargin,
}: {
  result: PricingResult;
  discount: number;
  onChange: (value: number) => void;
  alertMargin: number;
}) {
  const { reference, outcome, pricing } = result;
  const margin = MARGIN_STYLE[outcome.marginStatus];
  const profitDelta = outcome.netProfit - reference.profitWithoutDiscount;
  const marginDelta = outcome.netMarginPercent - reference.marginWithoutDiscount;
  const sliderMax = Math.max(50, Math.ceil(reference.maxDiscountBeforeLoss / 5) * 5 + 10);

  return (
    <Card>
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[15px] font-semibold text-ink">Desconto manual</p>
            <p className="text-xs text-ink-muted">Veja o impacto na margem em tempo real.</p>
          </div>
          <div className="w-28">
            <NumberInput value={discount} onValueChange={onChange} min={0} max={100} maxDecimals={1} suffix="%" />
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={Math.min(100, sliderMax)}
          step={0.5}
          value={discount}
          onChange={(e) => onChange(Number(e.target.value))}
          className="range-primary mt-4 w-full"
          aria-label="Desconto em percentual"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[0, 5, 10, 15, 20].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => onChange(v)}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-semibold ring-1 transition-colors',
                discount === v
                  ? 'bg-primary text-white ring-primary'
                  : 'bg-white text-ink-muted ring-surface-border hover:text-ink',
              )}
            >
              {v}%
            </button>
          ))}
        </div>

        <div className={cn('mt-4 grid grid-cols-2 gap-3 rounded-lg p-3 ring-1', margin.bg, margin.ring)}>
          <div>
            <p className="text-[11px] font-semibold uppercase text-ink-muted">Margem líquida</p>
            <p className={cn('text-lg font-extrabold tabular-nums', margin.text)}>
              {formatPercent(outcome.netMarginPercent)}
            </p>
            {discount > 0 && (
              <p className="flex items-center gap-1 text-[11px] font-semibold tabular-nums text-ink-muted">
                <TrendingDown size={12} className="text-red-500" />
                {formatNumber(marginDelta, 1)} p.p. (era {formatPercent(reference.marginWithoutDiscount)})
              </p>
            )}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase text-ink-muted">Lucro líquido</p>
            <p className={cn('text-lg font-extrabold tabular-nums', margin.text)}>{formatCurrency(outcome.netProfit)}</p>
            {discount > 0 && (
              <p className="flex items-center gap-1 text-[11px] font-semibold tabular-nums text-ink-muted">
                {profitDelta < 0 ? (
                  <TrendingDown size={12} className="text-red-500" />
                ) : (
                  <TrendingUp size={12} className="text-emerald-600" />
                )}
                {formatCurrency(profitDelta)}
              </p>
            )}
          </div>
        </div>

        <dl className="mt-3 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <dt className="text-ink-muted">Desconto máx. mantendo margem de {formatNumber(alertMargin, 0)}%</dt>
            <dd className="font-semibold tabular-nums text-accent-700">
              {formatPercent(reference.maxDiscountKeepingAlertMargin)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-muted">Desconto máx. antes do prejuízo</dt>
            <dd className="font-semibold tabular-nums text-red-600">{formatPercent(reference.maxDiscountBeforeLoss)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-muted">Ponto de equilíbrio (lucro zero)</dt>
            <dd className="font-semibold tabular-nums text-ink">{formatCurrency(reference.breakEvenPrice)}</dd>
          </div>
          {pricing.discountValue > 0 && (
            <div className="flex justify-between">
              <dt className="text-ink-muted">Valor do desconto concedido</dt>
              <dd className="font-semibold tabular-nums text-ink">{formatCurrency(pricing.discountValue)}</dd>
            </div>
          )}
        </dl>
      </div>
    </Card>
  );
}
