import { useState } from 'react';
import { BadgePercent, Calculator, Landmark, Percent, RotateCcw, Save, ShieldCheck, TriangleExclamationPoint } from 'lucide-react';
import { DEFAULT_FINANCIAL_SETTINGS } from '@/domain/defaults';
import { roundMoney } from '@/domain/money';
import {
  computeMarkupDivisor,
  computeProportionalDasPercent,
  computeVariableExpensesPercent,
  priceForCost,
} from '@/domain/pricingEngine';
import { repositories } from '@/services/database';
import { useSettingsDraft } from '@/shared/hooks/useSettingsDraft';
import { cn } from '@/shared/lib/cn';
import { formatCurrency, formatNumber, formatPercent } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { Field, NumberInput, SegmentedControl, Toggle } from '@/shared/ui/Form';
import { LoadingBlock, PageHeader } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';

export function MarkupPage() {
  const toast = useToast();
  const { draft, setDraft, update, dirty } = useSettingsDraft('financial');
  const [sampleCost, setSampleCost] = useState(100);

  if (!draft) return <LoadingBlock label="Carregando regras financeiras…" />;

  const variable = computeVariableExpensesPercent(draft);
  const divisor = computeMarkupDivisor(variable, draft.desiredMarginPercent);
  const divisorValid = divisor > 0.01;
  const proportionalDas = computeProportionalDasPercent(draft.dasMonthlyValue, draft.averageMonthlyRevenue);

  const sample = priceForCost(sampleCost, draft);
  const price = roundMoney(sample.price);
  const taxes = roundMoney(price * (variable / 100));
  const profit = roundMoney(price - sampleCost - taxes);
  const margin = price > 0 ? (profit / price) * 100 : 0;
  const marginTone = profit < 0 ? 'text-red-600' : margin < draft.lowMarginAlertPercent ? 'text-accent-700' : 'text-emerald-700';

  const save = async () => {
    await repositories.settings.saveFinancial(draft);
    toast.success('Regras financeiras salvas', 'O simulador já está usando o novo markup.');
  };

  return (
    <>
      <PageHeader
        area="Área Financeira"
        title="Regras de Markup & Impostos"
        icon={Percent}
        description="Defina como o custo vira preço: margem desejada, impostos MEI, taxas de pagamento e pedido mínimo."
        badge={dirty ? <Badge tone="accent" dot>Alterações não salvas</Badge> : undefined}
        actions={
          <>
            <Button variant="outline" icon={RotateCcw} onClick={() => setDraft(DEFAULT_FINANCIAL_SETTINGS)}>
              Restaurar padrões
            </Button>
            <Button icon={Save} onClick={save} disabled={!dirty}>
              Salvar alterações
            </Button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          {/* Método */}
          <Card>
            <CardHeader
              icon={Calculator}
              tone="accent"
              title="Método de formação de preço"
              description="O markup divisor garante a margem líquida desejada já descontando impostos e taxas."
              actions={
                <SegmentedControl
                  size="sm"
                  value={draft.markupMode}
                  onChange={(markupMode) => update({ markupMode })}
                  options={[
                    { value: 'divisor', label: 'Divisor' },
                    { value: 'multiplicador', label: 'Multiplicador' },
                  ]}
                />
              }
            />
            <CardBody className="grid gap-5 md:grid-cols-2">
              <div
                className={cn(
                  'rounded-xl p-4 ring-1 transition-colors',
                  draft.markupMode === 'divisor' ? 'bg-accent-50/50 ring-accent-200' : 'bg-surface-muted ring-surface-border',
                )}
              >
                <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">Markup divisor (recomendado)</p>
                <Field label="Margem de lucro líquida desejada" className="mt-3">
                  <NumberInput
                    value={draft.desiredMarginPercent}
                    onValueChange={(desiredMarginPercent) => update({ desiredMarginPercent })}
                    min={0}
                    max={99}
                    maxDecimals={1}
                    suffix="%"
                  />
                </Field>
                <div className="mt-3 rounded-lg bg-white p-3 font-mono text-xs leading-relaxed text-ink ring-1 ring-surface-border">
                  <p>Divisor = (100 − (taxas% + margem%)) ÷ 100</p>
                  <p className="text-ink-muted">
                    = (100 − ({formatNumber(variable, 2)} + {formatNumber(draft.desiredMarginPercent, 1)})) ÷ 100
                  </p>
                  <p className={cn('font-bold', divisorValid ? 'text-accent-700' : 'text-red-600')}>
                    = {formatNumber(divisor, 4)} {divisorValid && `(≈ ×${formatNumber(1 / divisor, 3)})`}
                  </p>
                </div>
                {!divisorValid && (
                  <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-red-600">
                    <TriangleExclamationPoint size={14} className="mt-0.5 shrink-0" />
                    Taxas + margem precisam somar menos de 100%.
                  </p>
                )}
              </div>

              <div
                className={cn(
                  'rounded-xl p-4 ring-1 transition-colors',
                  draft.markupMode === 'multiplicador' ? 'bg-accent-50/50 ring-accent-200' : 'bg-surface-muted ring-surface-border',
                )}
              >
                <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">Markup multiplicador</p>
                <Field label="Multiplicador sobre o custo" className="mt-3">
                  <NumberInput
                    value={draft.markupMultiplier}
                    onValueChange={(markupMultiplier) => update({ markupMultiplier })}
                    min={1}
                    maxDecimals={2}
                    prefix="×"
                  />
                </Field>
                <div className="mt-3 rounded-lg bg-white p-3 font-mono text-xs leading-relaxed text-ink ring-1 ring-surface-border">
                  <p>Preço = custo × {formatNumber(draft.markupMultiplier, 2)}</p>
                  <p className="text-ink-muted">
                    Margem líquida implícita ≈{' '}
                    {formatPercent((1 - 1 / draft.markupMultiplier - variable / 100) * 100)}
                  </p>
                </div>
                <p className="mt-2 text-xs text-ink-muted">
                  Simples, mas a margem real varia conforme impostos e taxas. Use como referência ou comparativo.
                </p>
              </div>
            </CardBody>
          </Card>

          {/* Impostos */}
          <Card>
            <CardHeader
              icon={Landmark}
              tone="accent"
              title="Impostos & taxas variáveis"
              description="Percentuais cobrados sobre o preço de venda. Entram no divisor e no Raio-X do orçamento."
            />
            <CardBody className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="DAS MEI proporcional">
                  <NumberInput value={draft.dasPercent} onValueChange={(dasPercent) => update({ dasPercent })} min={0} maxDecimals={2} suffix="%" />
                </Field>
                <Field label="Maquininha / PIX / gateway">
                  <NumberInput value={draft.paymentFeePercent} onValueChange={(paymentFeePercent) => update({ paymentFeePercent })} min={0} maxDecimals={2} suffix="%" />
                </Field>
                <Field label="Outras despesas variáveis" hint="Comissões, marketplace…">
                  <NumberInput value={draft.otherVariablePercent} onValueChange={(otherVariablePercent) => update({ otherVariablePercent })} min={0} maxDecimals={2} suffix="%" />
                </Field>
              </div>

              <div className="rounded-xl bg-surface-muted p-4 ring-1 ring-surface-border">
                <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <BadgePercent size={16} className="text-accent" /> Calculadora do DAS proporcional
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  O DAS do MEI é um valor fixo mensal. Para precificar, distribua-o sobre o faturamento médio.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <Field label="DAS mensal">
                    <NumberInput value={draft.dasMonthlyValue} onValueChange={(dasMonthlyValue) => update({ dasMonthlyValue })} min={0} fixedDecimals={2} prefix="R$" />
                  </Field>
                  <Field label="Faturamento médio mensal">
                    <NumberInput value={draft.averageMonthlyRevenue} onValueChange={(averageMonthlyRevenue) => update({ averageMonthlyRevenue })} min={0} fixedDecimals={2} prefix="R$" />
                  </Field>
                  <Button
                    variant="accent"
                    onClick={() => update({ dasPercent: Math.round(proportionalDas * 100) / 100 })}
                    disabled={proportionalDas <= 0}
                  >
                    Aplicar {formatPercent(proportionalDas, 2)}
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-ink px-4 py-3 text-sm text-slate-300">
                <span>Total de despesas variáveis sobre o preço</span>
                <span className="text-lg font-bold tabular-nums text-white">{formatPercent(variable, 2)}</span>
              </div>
            </CardBody>
          </Card>

          {/* Pedido mínimo e alertas */}
          <Card>
            <CardHeader
              icon={ShieldCheck}
              title="Pedido mínimo, alertas e proposta"
              description="Proteções contra prejuízo em pedidos pequenos e descontos excessivos."
            />
            <CardBody className="grid gap-5 sm:grid-cols-2">
              <Field label="Pedido mínimo" hint="Aplicado quando o cálculo fica abaixo deste valor.">
                <NumberInput value={draft.minimumOrderValue} onValueChange={(minimumOrderValue) => update({ minimumOrderValue })} min={0} fixedDecimals={2} prefix="R$" />
              </Field>
              <div className="flex items-end pb-1">
                <Toggle
                  checked={draft.applyMinimumByDefault}
                  onChange={(applyMinimumByDefault) => update({ applyMinimumByDefault })}
                  tone="accent"
                  label="Aplicar automaticamente"
                  description="Novo orçamento começa com o pedido mínimo ligado."
                />
              </div>
              <Field label="Alerta de margem baixa" hint="Abaixo disso o simulador fica laranja.">
                <NumberInput value={draft.lowMarginAlertPercent} onValueChange={(lowMarginAlertPercent) => update({ lowMarginAlertPercent })} min={0} max={99} maxDecimals={1} suffix="%" />
              </Field>
              <Field label="Validade da proposta" hint="Exibida na mensagem do WhatsApp.">
                <NumberInput value={draft.quoteValidityDays} onValueChange={(quoteValidityDays) => update({ quoteValidityDays })} min={1} integer suffix="dias" />
              </Field>
            </CardBody>
          </Card>
        </div>

        {/* Prévia */}
        <div className="xl:col-span-4">
          <Card className="xl:sticky xl:top-8">
            <CardHeader icon={Calculator} tone="primary" title="Prévia da regra" description="Quanto cobrar por um custo de produção." />
            <CardBody className="space-y-4">
              <Field label="Custo de produção">
                <NumberInput value={sampleCost} onValueChange={setSampleCost} min={0} fixedDecimals={2} prefix="R$" />
              </Field>
              <div className="rounded-xl bg-surface-muted p-4 text-center ring-1 ring-surface-border">
                <p className="text-xs font-bold uppercase text-ink-muted">
                  Preço sugerido ({sample.appliedMode === 'divisor' ? 'divisor' : 'multiplicador'})
                </p>
                <p className="mt-1 text-3xl font-black tabular-nums text-ink">{formatCurrency(price)}</p>
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Custo de produção</dt>
                  <dd className="tabular-nums">{formatCurrency(sampleCost)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Impostos & taxas ({formatPercent(variable, 2)})</dt>
                  <dd className="tabular-nums">{formatCurrency(taxes)}</dd>
                </div>
                <div className="flex justify-between border-t border-surface-border pt-2">
                  <dt className="font-semibold text-ink">Lucro líquido</dt>
                  <dd className={cn('font-bold tabular-nums', marginTone)}>
                    {formatCurrency(profit)} · {formatPercent(margin)}
                  </dd>
                </div>
              </dl>
              {price < draft.minimumOrderValue && draft.applyMinimumByDefault && (
                <p className="rounded-lg bg-accent-50 px-3 py-2 text-xs font-medium text-accent-700 ring-1 ring-accent-200">
                  Abaixo do pedido mínimo: o simulador cobraria {formatCurrency(draft.minimumOrderValue)}.
                </p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
