import type { ReactNode } from 'react';
import { Cpu, Flame, Gauge, Lightbulb, RotateCcw, Ruler, Save, Scan, User, Wrench, Zap } from 'lucide-react';
import { DEFAULT_MACHINE_SETTINGS } from '@/domain/defaults';
import { computeMachineCost } from '@/domain/pricingEngine';
import type { MachineCostBreakdown } from '@/domain/types';
import { repositories } from '@/services/database';
import { useSettingsDraft } from '@/shared/hooks/useSettingsDraft';
import { formatCurrency, formatNumber, formatPreciseCurrency } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { Field, NumberInput, Toggle } from '@/shared/ui/Form';
import { LoadingBlock, PageHeader } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';

type ComponentKey = keyof MachineCostBreakdown['perHour'];

const COMPONENT_META: Record<ComponentKey, { label: string; color: string }> = {
  depreciacao: { label: 'Depreciação da máquina', color: '#0F172A' },
  tubo: { label: 'Tubo laser CO₂', color: '#E60067' },
  oticas: { label: 'Lentes & espelhos', color: '#00B4D8' },
  manutencao: { label: 'Manutenção preventiva', color: '#F77F00' },
  energia: { label: 'Energia elétrica', color: '#94A3B8' },
};

function CostRow({
  icon: Icon,
  title,
  perHour,
  children,
}: {
  icon: typeof Cpu;
  title: string;
  perHour: number;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-3 rounded-lg bg-surface-muted p-3 ring-1 ring-surface-border md:grid-cols-[1fr_150px] md:items-end">
      <div>
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
          <Icon size={15} className="text-secondary" /> {title}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">{children}</div>
      </div>
      <div className="rounded-lg bg-white px-3 py-2 text-right ring-1 ring-surface-border">
        <p className="text-sm font-bold tabular-nums text-ink">{formatCurrency(perHour)}/h</p>
        <p className="text-[11px] tabular-nums text-ink-muted">{formatPreciseCurrency(perHour / 60)}/min</p>
      </div>
    </div>
  );
}

export function MaquinaPage() {
  const toast = useToast();
  const { draft, setDraft, update, dirty } = useSettingsDraft('machine');

  if (!draft) return <LoadingBlock label="Carregando parâmetros…" />;

  const cost = computeMachineCost(draft);
  const components = (Object.keys(COMPONENT_META) as ComponentKey[]).map((key) => ({
    key,
    ...COMPONENT_META[key],
    value: cost.perHour[key],
    share: cost.calculatedPerHour > 0 ? (cost.perHour[key] / cost.calculatedPerHour) * 100 : 0,
  }));

  const save = async () => {
    await repositories.settings.saveMachine(draft);
    toast.success('Parâmetros da máquina salvos', 'O simulador já está usando os novos valores.');
  };

  return (
    <>
      <PageHeader
        area="Área Operacional"
        title="Parâmetros da Máquina Laser"
        icon={Cpu}
        description="Custo real por minuto de operação, fator de perda (nesting/kerf), mão de obra e insumos padrão."
        badge={dirty ? <Badge tone="accent" dot>Alterações não salvas</Badge> : undefined}
        actions={
          <>
            <Button variant="outline" icon={RotateCcw} onClick={() => setDraft(DEFAULT_MACHINE_SETTINGS)}>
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
          <Card>
            <CardHeader
              icon={Gauge}
              tone="secondary"
              title="Custo operacional da máquina (R$/minuto)"
              description="Soma de depreciação, tubo laser, óticas, manutenção e energia por hora de operação."
            />
            <CardBody className="space-y-3">
              <CostRow icon={Cpu} title="Depreciação da máquina" perHour={cost.perHour.depreciacao}>
                <Field label="Valor da máquina">
                  <NumberInput value={draft.machineValue} onValueChange={(machineValue) => update({ machineValue })} min={0} fixedDecimals={2} prefix="R$" />
                </Field>
                <Field label="Vida útil estimada">
                  <NumberInput value={draft.machineLifeHours} onValueChange={(machineLifeHours) => update({ machineLifeHours })} min={0} integer suffix="h" />
                </Field>
              </CostRow>
              <CostRow icon={Flame} title="Tubo laser CO₂" perHour={cost.perHour.tubo}>
                <Field label="Preço de reposição">
                  <NumberInput value={draft.tubeCost} onValueChange={(tubeCost) => update({ tubeCost })} min={0} fixedDecimals={2} prefix="R$" />
                </Field>
                <Field label="Vida útil do tubo">
                  <NumberInput value={draft.tubeLifeHours} onValueChange={(tubeLifeHours) => update({ tubeLifeHours })} min={0} integer suffix="h" />
                </Field>
              </CostRow>
              <CostRow icon={Scan} title="Lentes & espelhos" perHour={cost.perHour.oticas}>
                <Field label="Custo do kit">
                  <NumberInput value={draft.opticsCost} onValueChange={(opticsCost) => update({ opticsCost })} min={0} fixedDecimals={2} prefix="R$" />
                </Field>
                <Field label="Vida útil">
                  <NumberInput value={draft.opticsLifeHours} onValueChange={(opticsLifeHours) => update({ opticsLifeHours })} min={0} integer suffix="h" />
                </Field>
              </CostRow>
              <CostRow icon={Wrench} title="Manutenção preventiva" perHour={cost.perHour.manutencao}>
                <Field label="Custo mensal">
                  <NumberInput value={draft.maintenanceMonthly} onValueChange={(maintenanceMonthly) => update({ maintenanceMonthly })} min={0} fixedDecimals={2} prefix="R$" />
                </Field>
                <Field label="Horas de corte por mês">
                  <NumberInput value={draft.monthlyOperatingHours} onValueChange={(monthlyOperatingHours) => update({ monthlyOperatingHours })} min={0} integer suffix="h" />
                </Field>
              </CostRow>
              <CostRow icon={Zap} title="Energia elétrica" perHour={cost.perHour.energia}>
                <Field label="Potência total" hint="Laser + chiller + exaustor">
                  <NumberInput value={draft.powerKw} onValueChange={(powerKw) => update({ powerKw })} min={0} maxDecimals={2} suffix="kW" />
                </Field>
                <Field label="Tarifa de energia">
                  <NumberInput value={draft.energyTariffKwh} onValueChange={(energyTariffKwh) => update({ energyTariffKwh })} min={0} maxDecimals={4} prefix="R$" suffix="/kWh" />
                </Field>
              </CostRow>

              <div className="rounded-lg p-3 ring-1 ring-accent-200">
                <Toggle
                  tone="accent"
                  checked={draft.costPerMinuteOverride !== null}
                  onChange={(on) =>
                    update({ costPerMinuteOverride: on ? Math.round(cost.calculatedPerMinute * 10000) / 10000 : null })
                  }
                  label="Definir custo por minuto manualmente"
                  description="Substitui o cálculo pelos componentes acima (útil se você já conhece seu custo real)."
                />
                {draft.costPerMinuteOverride !== null && (
                  <div className="mt-3 max-w-xs">
                    <NumberInput
                      value={draft.costPerMinuteOverride}
                      onValueChange={(costPerMinuteOverride) => update({ costPerMinuteOverride })}
                      min={0}
                      maxDecimals={4}
                      prefix="R$"
                      suffix="/min"
                    />
                  </div>
                )}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              icon={Ruler}
              tone="accent"
              title="Fator de perda / aproveitamento (Nesting)"
              description="Percentual somado à área da peça para cobrir retalhos sem uso, espaçamento entre peças e kerf do feixe."
            />
            <CardBody>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="w-full sm:w-40">
                  <NumberInput value={draft.wasteFactorPercent} onValueChange={(wasteFactorPercent) => update({ wasteFactorPercent })} min={0} max={200} maxDecimals={1} suffix="%" />
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={1}
                  value={Math.min(50, draft.wasteFactorPercent)}
                  onChange={(e) => update({ wasteFactorPercent: Number(e.target.value) })}
                  className="range-primary w-full"
                  aria-label="Fator de perda"
                />
              </div>
              <p className="mt-3 text-sm text-ink-muted">
                Uma peça de <strong className="text-ink">100 cm²</strong> passa a consumir{' '}
                <strong className="text-ink">{formatNumber(100 * (1 + draft.wasteFactorPercent / 100), 1)} cm²</strong> de chapa no
                cálculo. Recomendado: 10–20% para peças pequenas e lotes variados.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              icon={User}
              title="Mão de obra, setup e insumos padrão"
              description="Tempo humano é custo: preparar o arquivo no LightBurn, posicionar a chapa, limpar e montar."
            />
            <CardBody className="grid gap-4 sm:grid-cols-3">
              <Field label="Valor da hora de trabalho" hint={`${formatPreciseCurrency(draft.laborHourlyRate / 60, 2)}/min`}>
                <NumberInput value={draft.laborHourlyRate} onValueChange={(laborHourlyRate) => update({ laborHourlyRate })} min={0} fixedDecimals={2} prefix="R$" suffix="/h" />
              </Field>
              <Field label="Setup padrão por pedido" hint="Sugerido ao abrir o simulador">
                <NumberInput value={draft.defaultSetupMinutes} onValueChange={(defaultSetupMinutes) => update({ defaultSetupMinutes })} min={0} maxDecimals={1} suffix="min" />
              </Field>
              <Field label="Insumos extras padrão" hint="Embalagem, fita, cola…">
                <NumberInput value={draft.defaultExtrasPerOrder} onValueChange={(defaultExtrasPerOrder) => update({ defaultExtrasPerOrder })} min={0} fixedDecimals={2} prefix="R$" />
              </Field>
            </CardBody>
          </Card>
        </div>

        {/* Resumo */}
        <div className="xl:col-span-4">
          <div className="grid gap-6 md:grid-cols-2 xl:sticky xl:top-8 xl:grid-cols-1">
            <div className="overflow-hidden rounded-xl bg-ink text-white shadow-lift">
              <div className="p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Custo efetivo da máquina</p>
                <p className="mt-1 text-4xl font-black tabular-nums">
                  {formatPreciseCurrency(cost.effectivePerMinute)}
                  <span className="text-lg font-semibold text-slate-400">/min</span>
                </p>
                <p className="text-sm tabular-nums text-slate-400">
                  {formatCurrency(cost.effectivePerMinute * 60)}/hora{cost.isOverridden && ' · valor manual'}
                </p>

                <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-white/10">
                  {components.map((c) => (
                    <div key={c.key} style={{ width: `${c.share}%`, backgroundColor: c.color === '#0F172A' ? '#475569' : c.color }} />
                  ))}
                </div>
                <ul className="mt-4 space-y-2 text-sm">
                  {components.map((c) => (
                    <li key={c.key} className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: c.color === '#0F172A' ? '#475569' : c.color }}
                      />
                      <span className="flex-1 text-slate-300">{c.label}</span>
                      <span className="tabular-nums text-white">{formatCurrency(c.value)}/h</span>
                      <span className="w-10 text-right text-xs tabular-nums text-slate-500">{formatNumber(c.share, 0)}%</span>
                    </li>
                  ))}
                </ul>
                {cost.isOverridden && (
                  <p className="mt-3 rounded-lg bg-accent/15 px-3 py-2 text-xs text-accent-200">
                    Calculado pelos componentes: {formatPreciseCurrency(cost.calculatedPerMinute)}/min (ignorado).
                  </p>
                )}
              </div>
            </div>

            <Card>
              <CardHeader icon={Lightbulb} tone="accent" title="Simulação rápida" />
              <CardBody className="space-y-2 text-sm">
                {[5, 15, 30, 60].map((min) => (
                  <div key={min} className="flex justify-between">
                    <span className="text-ink-muted">{min} min de corte/gravação</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(min * cost.effectivePerMinute)}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-surface-border pt-2">
                  <span className="text-ink-muted">Setup padrão ({formatNumber(draft.defaultSetupMinutes, 1)} min)</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency((draft.defaultSetupMinutes / 60) * draft.laborHourlyRate)}
                  </span>
                </div>
              </CardBody>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
