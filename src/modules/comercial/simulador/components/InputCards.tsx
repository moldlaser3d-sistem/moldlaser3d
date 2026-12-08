import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Clock,
  Cpu,
  FileText,
  Layers,
  Package,
  Phone,
  Plus,
  Ruler,
  ShoppingBasket,
  Trash,
  User,
} from 'lucide-react';
import type { Material, PricingResult, SystemSettings } from '@/domain/types';
import { cn, readableTextOn } from '@/shared/lib/cn';
import {
  formatCostPerCm2,
  formatCurrency,
  formatMinutes,
  formatNumber,
  formatPreciseCurrency,
} from '@/shared/lib/format';
import { maskPhone } from '@/shared/lib/masks';
import { Badge } from '@/shared/ui/Badge';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { Field, NumberInput, SegmentedControl, Textarea, TextInput, Toggle } from '@/shared/ui/Form';
import type { JobMode, SimulatorForm, SimulatorLayer } from '../simulatorState';
import { MaterialSelect } from './MaterialSelect';
import { BasketForm, BoxForm } from './ShapeCards';

/* ------------------------------------------------------------------ */
/* 1. Cliente & Projeto                                                */
/* ------------------------------------------------------------------ */

export function ClientProjectCard({
  form,
  onChange,
}: {
  form: SimulatorForm;
  onChange: (patch: Partial<SimulatorForm>) => void;
}) {
  const phoneDigits = form.clientPhone.replace(/\D/g, '');
  const phoneInvalid = phoneDigits.length > 0 && phoneDigits.length < 10;
  return (
    <Card>
      <CardHeader icon={User} title="Dados do Cliente e Projeto" description="Quem está pedindo e o que será produzido." />
      <CardBody className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome do cliente" htmlFor="client-name">
          <TextInput
            id="client-name"
            placeholder="Ex.: Mariana Alves"
            value={form.clientName}
            onChange={(e) => onChange({ clientName: e.target.value })}
            prefix={<User size={15} />}
          />
        </Field>
        <Field
          label="Telefone / WhatsApp"
          htmlFor="client-phone"
          error={phoneInvalid ? 'Informe DDD + número.' : undefined}
        >
          <TextInput
            id="client-phone"
            inputMode="tel"
            placeholder="(XX) XXXXX-XXXX"
            value={form.clientPhone}
            onChange={(e) => onChange({ clientPhone: maskPhone(e.target.value) })}
            prefix={<Phone size={15} />}
          />
        </Field>
        <Field label="Projeto / Arquivo LightBurn" htmlFor="project-name" className="sm:col-span-2">
          <TextInput
            id="project-name"
            placeholder="Ex.: Chaveiros formatura — chaveiro_v3.lbrn2"
            value={form.projectName}
            onChange={(e) => onChange({ projectName: e.target.value })}
            prefix={<FileText size={15} />}
          />
        </Field>
        <Field label="Observações internas" htmlFor="notes" className="sm:col-span-2" hint="Não são enviadas ao cliente.">
          <Textarea
            id="notes"
            rows={2}
            placeholder="Prazo combinado, detalhes de acabamento, referência de arte…"
            value={form.notes}
            onChange={(e) => onChange({ notes: e.target.value })}
          />
        </Field>
      </CardBody>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Dados técnicos (simulando o output do LightBurn)                  */
/* ------------------------------------------------------------------ */

function LayerRow({
  layer,
  index,
  total,
  materials,
  result,
  onChange,
  onRemove,
  onMove,
}: {
  layer: SimulatorLayer;
  index: number;
  total: number;
  materials: Material[];
  result: PricingResult | null;
  onChange: (patch: Partial<SimulatorLayer>) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}) {
  const material = materials.find((m) => m.id === layer.materialId);
  const cost = result?.layers[index];
  const badgeColor = material?.finish === 'transparente' ? '#0096C7' : (material?.color ?? '#94A3B8');
  return (
    <div className="rounded-lg bg-surface-muted p-3 ring-1 ring-surface-border">
      <div className="flex items-center gap-2">
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold ring-1 ring-black/10"
          style={{ backgroundColor: badgeColor, color: readableTextOn(badgeColor) }}
        >
          {index + 1}
        </span>
        <p className="flex-1 text-xs font-bold uppercase tracking-wide text-ink-muted">
          Camada {index + 1}
          {index === 0 && total > 1 && <span className="ml-1 font-medium normal-case text-slate-400">(base)</span>}
          {layer.label && <span className="ml-2 font-medium normal-case text-secondary-700">· {layer.label}</span>}
        </p>
        {total > 1 && (
          <>
            <IconButton icon={ArrowDown} label="Mover para baixo" onClick={() => onMove(-1)} disabled={index === 0} />
            <IconButton icon={ArrowUp} label="Mover para cima" onClick={() => onMove(1)} disabled={index === total - 1} />
            <IconButton icon={Trash} label="Remover camada" tone="danger" onClick={onRemove} />
          </>
        )}
      </div>
      <div className="mt-2.5 grid gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Field label="Material" htmlFor={`mat-${layer.uid}`}>
          <MaterialSelect
            id={`mat-${layer.uid}`}
            value={layer.materialId}
            materials={materials}
            onChange={(materialId) => onChange({ materialId })}
          />
        </Field>
        <Field label="Largura" htmlFor={`w-${layer.uid}`}>
          <NumberInput
            id={`w-${layer.uid}`}
            value={layer.widthCm}
            onValueChange={(widthCm) => onChange({ widthCm })}
            min={0}
            maxDecimals={2}
            suffix="cm"
          />
        </Field>
        <Field label="Altura" htmlFor={`h-${layer.uid}`}>
          <NumberInput
            id={`h-${layer.uid}`}
            value={layer.heightCm}
            onValueChange={(heightCm) => onChange({ heightCm })}
            min={0}
            maxDecimals={2}
            suffix="cm"
          />
        </Field>
      </div>
      {cost && !cost.missingMaterial && (
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-muted tabular-nums">
          <span>
            Área {formatNumber(cost.areaPerPieceCm2, 1)} cm²
            {layer.areaCm2 ? ' (área real importada)' : ''}
          </span>
          <span>c/ perda {formatNumber(cost.areaWithWastePerPieceCm2, 1)} cm²</span>
          <span>{formatCostPerCm2(cost.costPerCm2)}/cm²</span>
          <span className="font-semibold text-ink">{formatCurrency(cost.costPerPiece)}/peça</span>
        </p>
      )}
    </div>
  );
}

export function TechnicalDataCard({
  form,
  materials,
  settings,
  result,
  onChange,
  onLayerChange,
  onAddLayer,
  onRemoveLayer,
  onMoveLayer,
}: {
  form: SimulatorForm;
  materials: Material[];
  settings: SystemSettings;
  result: PricingResult | null;
  onChange: (patch: Partial<SimulatorForm>) => void;
  onLayerChange: (uid: string, patch: Partial<SimulatorLayer>) => void;
  onAddLayer: () => void;
  onRemoveLayer: (uid: string) => void;
  onMoveLayer: (uid: string, direction: -1 | 1) => void;
}) {
  return (
    <Card>
      <CardHeader
        icon={Cpu}
        tone="secondary"
        title="Dados Técnicos do Job"
        description="Parâmetros obtidos no LightBurn (no futuro, recebidos automaticamente via JSON)."
        actions={<Badge tone="secondary">LightBurn</Badge>}
      />
      <CardBody className="space-y-5">
        {/* Tipo de peça: camadas livres, caixa ou cesta */}
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl<JobMode>
              value={form.mode}
              onChange={(mode) => onChange({ mode })}
              size="sm"
              options={[
                { value: 'camadas', label: <span className="flex items-center gap-1.5"><Layers size={14} /> Camadas</span> },
                { value: 'caixa', label: <span className="flex items-center gap-1.5"><Box size={14} /> Caixa</span> },
                { value: 'cesta', label: <span className="flex items-center gap-1.5"><ShoppingBasket size={14} /> Cesta</span> },
              ]}
            />
            <Link to="/operacional/materiais" className="text-xs font-semibold text-ink-muted hover:text-primary">
              Gerenciar chapas
            </Link>
          </div>
          <p className="mb-3 text-[11px] text-ink-muted">
            Os materiais aparecem por modelo (tipo, cor e espessura) com o <strong>custo médio</strong> das chapas compradas.
          </p>
          {form.mode === 'caixa' && (
            <BoxForm box={form.box} materials={materials} onChange={(patch) => onChange({ box: { ...form.box, ...patch } })} />
          )}
          {form.mode === 'cesta' && (
            <BasketForm
              basket={form.basket}
              materials={materials}
              onChange={(patch) => onChange({ basket: { ...form.basket, ...patch } })}
            />
          )}
          {form.mode === 'camadas' && (
            <>
              <div className="space-y-2.5">
                {form.layers.map((layer, index) => (
                  <LayerRow
                    key={layer.uid}
                    layer={layer}
                    index={index}
                    total={form.layers.length}
                    materials={materials}
                    result={result}
                    onChange={(patch) => onLayerChange(layer.uid, patch)}
                    onRemove={() => onRemoveLayer(layer.uid)}
                    onMove={(direction) => onMoveLayer(layer.uid, direction)}
                  />
                ))}
              </div>
              <Button variant="outline" size="sm" icon={Plus} onClick={onAddLayer} className="mt-2.5">
                Adicionar camada
              </Button>
            </>
          )}
        </div>

        {/* Lote e tempos */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Quantidade" htmlFor="qty">
            <NumberInput
              id="qty"
              integer
              min={1}
              value={form.quantity}
              onValueChange={(quantity) => onChange({ quantity })}
              suffix="pç"
            />
          </Field>
          <Field label="Tempo LightBurn / peça" htmlFor="cut-min" className="xl:col-span-2">
            <div className="grid grid-cols-2 gap-2">
              <NumberInput
                id="cut-min"
                integer
                min={0}
                value={form.cutMinutes}
                onValueChange={(cutMinutes) => onChange({ cutMinutes })}
                suffix="min"
                prefix={<Clock size={15} />}
              />
              <NumberInput
                aria-label="Segundos"
                integer
                min={0}
                max={59}
                value={form.cutSeconds}
                onValueChange={(cutSeconds) => onChange({ cutSeconds })}
                suffix="seg"
              />
            </div>
          </Field>
          <Field label="Acabamento / peça" htmlFor="finishing" hint="Limpeza, montagem">
            <NumberInput
              id="finishing"
              min={0}
              maxDecimals={2}
              value={form.finishingMinutesPerPiece}
              onValueChange={(finishingMinutesPerPiece) => onChange({ finishingMinutesPerPiece })}
              suffix="min"
            />
          </Field>
          <Field label="Setup do pedido" htmlFor="setup" hint="Preparo do arquivo">
            <NumberInput
              id="setup"
              min={0}
              maxDecimals={1}
              value={form.setupMinutes}
              onValueChange={(setupMinutes) => onChange({ setupMinutes })}
              suffix="min"
            />
          </Field>
          <Field
            label="Custos adicionais"
            htmlFor="extras"
            hint="Embalagem, cola, fita, ferragens"
            className="xl:col-span-2"
          >
            <NumberInput
              id="extras"
              min={0}
              fixedDecimals={2}
              value={form.extraCosts}
              onValueChange={(extraCosts) => onChange({ extraCosts })}
              prefix="R$"
            />
          </Field>
        </div>

        {/* Pedido mínimo */}
        <div className="flex flex-col gap-3 rounded-lg bg-accent-50/50 p-3 ring-1 ring-accent-100 sm:flex-row sm:items-center sm:justify-between">
          <Toggle
            tone="accent"
            checked={form.applyMinimumOrder}
            onChange={(applyMinimumOrder) => onChange({ applyMinimumOrder })}
            label={`Aplicar pedido mínimo (${formatCurrency(settings.financial.minimumOrderValue)})`}
            description="Desligue para fazer override manual do valor mínimo."
          />
          <Package size={18} className="hidden text-accent sm:block" />
        </div>

        {/* Resumo operacional */}
        {result && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className={cn('flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-ink-muted')}>
              <Clock size={12} /> Máquina: <strong className="text-ink">{formatMinutes(result.time.machineMinutes)}</strong>
            </span>
            <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-ink-muted">
              <User size={12} /> Mão de obra: <strong className="text-ink">{formatMinutes(result.time.laborMinutes)}</strong>
            </span>
            <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-ink-muted">
              <Ruler size={12} /> Perda: <strong className="text-ink">{formatNumber(settings.machine.wasteFactorPercent, 1)}%</strong>
            </span>
            <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-ink-muted">
              <Cpu size={12} /> Máquina:{' '}
              <strong className="text-ink">{formatPreciseCurrency(result.machineCost.effectivePerMinute)}/min</strong>
            </span>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
