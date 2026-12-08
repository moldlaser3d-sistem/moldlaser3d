import { useMemo, useState } from 'react';
import { Boxes, Cylinder, Eye, EyeOff, Layers, Palette, Pencil, Plus, Trash } from 'lucide-react';
import {
  COLOR_PALETTE,
  DEFAULT_APPEARANCE_BY_TYPE,
  MATERIAL_FINISH_LABEL,
  MATERIAL_TYPE_LABEL,
  colorNameForHex,
} from '@/domain/defaults';
import { materialCostPerCm2 } from '@/domain/pricingEngine';
import type { Material, MaterialFinish, MaterialType } from '@/domain/types';
import { repositories, type MaterialInput } from '@/services/database';
import { useMaterials } from '@/services/database/hooks';
import { cn } from '@/shared/lib/cn';
import { formatCostPerCm2, formatCurrency, formatNumber, formatPreciseCurrency } from '@/shared/lib/format';
import { Badge, type BadgeTone } from '@/shared/ui/Badge';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field, NumberInput, SegmentedControl, Select, TextInput, Toggle } from '@/shared/ui/Form';
import { ConfirmDialog, Modal } from '@/shared/ui/Modal';
import { EmptyState, LoadingBlock, PageHeader, StatCard } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';

const TYPE_TONE: Record<MaterialType, BadgeTone> = {
  acrilico: 'secondary',
  mdf: 'accent',
  outros: 'neutral',
  filamento: 'primary',
};

const SHEET_TYPES: MaterialType[] = ['acrilico', 'mdf', 'outros'];

const isFilament = (m: { type: MaterialType }) => m.type === 'filamento';

/** Custo por grama de um rolo de filamento. */
const filamentCostPerGram = (m: Pick<Material, 'sheetPrice' | 'weightG'>) => (m.weightG > 0 ? m.sheetPrice / m.weightG : 0);

/** Custo unitário comparável do material: R$/cm² (chapa) ou R$/g (filamento). */
const unitCost = (m: Material | MaterialInput) => (isFilament(m) ? filamentCostPerGram(m) : materialCostPerCm2(m));

const formatUnitCost = (m: { type: MaterialType }, value: number) =>
  isFilament(m) ? `${formatPreciseCurrency(value, 4)}/g` : `${formatCostPerCm2(value)}/cm²`;

const unitLabel = (type: MaterialType, qty: number) => (type === 'filamento' ? (qty === 1 ? 'rolo' : 'rolos') : qty === 1 ? 'chapa' : 'chapas');

const emptyMaterial = (type: MaterialType = 'acrilico'): MaterialInput => {
  const appearance = DEFAULT_APPEARANCE_BY_TYPE[type];
  return {
    name: '',
    type,
    thicknessMm: type === 'filamento' ? 0 : 3,
    sheetWidthCm: type === 'filamento' ? 0 : 100,
    sheetHeightCm: type === 'filamento' ? 0 : 60,
    sheetPrice: 0,
    quantity: 1,
    weightG: type === 'filamento' ? 1000 : 0,
    ...appearance,
    colorName: colorNameForHex(appearance.color),
    active: true,
  };
};

function MaterialSwatch({ material, size = 'md' }: { material: Pick<Material, 'color' | 'finish'>; size?: 'md' | 'lg' }) {
  return (
    <span
      className={cn(
        'relative inline-block shrink-0 overflow-hidden rounded-lg ring-1 ring-black/10',
        size === 'lg' ? 'h-12 w-12' : 'h-9 w-9',
      )}
      style={{ backgroundColor: material.color }}
    >
      {material.finish === 'transparente' && (
        <span className="absolute inset-0 bg-gradient-to-br from-white/70 via-transparent to-white/30" />
      )}
      {material.finish === 'espelhado' && (
        <span className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/60 to-white/0" />
      )}
      {material.finish === 'madeira' && (
        <span className="absolute inset-0 bg-[repeating-linear-gradient(100deg,transparent_0_5px,rgb(0_0_0/0.08)_5px_7px)]" />
      )}
    </span>
  );
}

function MaterialFormModal({
  open,
  initial,
  editingId,
  onClose,
}: {
  open: boolean;
  initial: MaterialInput;
  editingId: string | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const [data, setData] = useState<MaterialInput>(initial);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  const set = (patch: Partial<MaterialInput>) => setData((d) => ({ ...d, ...patch }));
  const filament = isFilament(data);
  const costPerCm2 = materialCostPerCm2(data);
  const costPerGram = filamentCostPerGram(data);
  const sheetArea = data.sheetWidthCm * data.sheetHeightCm;
  const errors = {
    name: !data.name.trim() ? 'Informe o nome do material.' : undefined,
    thickness: !filament && data.thicknessMm <= 0 ? 'Maior que zero.' : undefined,
    width: !filament && data.sheetWidthCm <= 0 ? 'Maior que zero.' : undefined,
    height: !filament && data.sheetHeightCm <= 0 ? 'Maior que zero.' : undefined,
    weight: filament && data.weightG <= 0 ? 'Informe o peso do rolo.' : undefined,
    quantity: data.quantity < 0 ? 'Não pode ser negativa.' : undefined,
    price: data.sheetPrice <= 0 ? 'Informe o preço pago.' : undefined,
  };
  const valid = !Object.values(errors).some(Boolean);

  const handleSave = async () => {
    setTouched(true);
    if (!valid) return;
    setSaving(true);
    try {
      const payload: MaterialInput = {
        ...data,
        name: data.name.trim(),
        colorName: data.colorName.trim(),
        quantity: Math.round(data.quantity),
        // Filamento não tem medidas de chapa; chapa não tem peso de rolo.
        ...(filament ? { thicknessMm: 0, sheetWidthCm: 0, sheetHeightCm: 0 } : { weightG: 0 }),
      };
      if (editingId) {
        await repositories.materials.update(editingId, payload);
        toast.success('Material atualizado', 'Orçamentos já salvos mantêm o preço antigo (snapshot).');
      } else {
        await repositories.materials.create(payload);
        toast.success(
          'Material cadastrado',
          filament ? `${payload.name} cadastrado no estoque de filamentos.` : `${payload.name} já está disponível no simulador.`,
        );
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const changeType = (type: MaterialType) => {
    const wasFilament = filament;
    const nowFilament = type === 'filamento';
    const appearance = DEFAULT_APPEARANCE_BY_TYPE[type];
    set({
      type,
      ...appearance,
      colorName: colorNameForHex(appearance.color),
      ...(nowFilament && !wasFilament ? { weightG: data.weightG > 0 ? data.weightG : 1000 } : {}),
      ...(!nowFilament && wasFilament ? { thicknessMm: 3, sheetWidthCm: 100, sheetHeightCm: 60 } : {}),
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        editingId
          ? filament
            ? 'Editar filamento'
            : 'Editar chapa'
          : filament
            ? 'Novo filamento (impressão 3D)'
            : 'Nova chapa / matéria-prima'
      }
      description={
        filament
          ? 'O custo por grama é calculado automaticamente a partir do preço e do peso do rolo.'
          : 'O custo por cm² é calculado automaticamente a partir do preço da chapa inteira.'
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={handleSave} loading={saving}>
            {editingId ? 'Salvar alterações' : 'Cadastrar material'}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-[1fr_220px]">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome do material" htmlFor="m-name" className="sm:col-span-2" error={touched ? errors.name : undefined}>
            <TextInput
              id="m-name"
              autoFocus
              placeholder={filament ? 'Ex.: PLA Preto Voolt 1kg' : 'Ex.: Acrílico Espelhado Dourado 2mm'}
              value={data.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          <Field label="Tipo" htmlFor="m-type">
            <Select id="m-type" value={data.type} onChange={(e) => changeType(e.target.value as MaterialType)}>
              {(Object.keys(MATERIAL_TYPE_LABEL) as MaterialType[]).map((t) => (
                <option key={t} value={t}>
                  {MATERIAL_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label={filament ? 'Quantidade de rolos' : 'Quantidade de chapas'}
            htmlFor="m-qty"
            hint="Quantas unidades iguais a esta você tem."
            error={touched ? errors.quantity : undefined}
          >
            <NumberInput
              id="m-qty"
              value={data.quantity}
              onValueChange={(quantity) => set({ quantity })}
              min={0}
              integer
              suffix={unitLabel(data.type, data.quantity)}
            />
          </Field>

          {filament ? (
            <Field label="Peso do rolo" htmlFor="m-weight" error={touched ? errors.weight : undefined}>
              <NumberInput id="m-weight" value={data.weightG} onValueChange={(weightG) => set({ weightG })} min={0} maxDecimals={1} suffix="g" />
            </Field>
          ) : (
            <>
              <Field label="Espessura" htmlFor="m-thk" error={touched ? errors.thickness : undefined}>
                <NumberInput id="m-thk" value={data.thicknessMm} onValueChange={(thicknessMm) => set({ thicknessMm })} min={0} maxDecimals={2} suffix="mm" />
              </Field>
              <Field label="Largura da chapa" htmlFor="m-w" error={touched ? errors.width : undefined}>
                <NumberInput id="m-w" value={data.sheetWidthCm} onValueChange={(sheetWidthCm) => set({ sheetWidthCm })} min={0} maxDecimals={1} suffix="cm" />
              </Field>
              <Field label="Altura da chapa" htmlFor="m-h" error={touched ? errors.height : undefined}>
                <NumberInput id="m-h" value={data.sheetHeightCm} onValueChange={(sheetHeightCm) => set({ sheetHeightCm })} min={0} maxDecimals={1} suffix="cm" />
              </Field>
            </>
          )}

          <Field
            label={filament ? 'Preço pago em 1 rolo' : 'Preço pago em 1 chapa inteira'}
            htmlFor="m-price"
            className={filament ? undefined : 'sm:col-span-2'}
            error={touched ? errors.price : undefined}
          >
            <NumberInput id="m-price" value={data.sheetPrice} onValueChange={(sheetPrice) => set({ sheetPrice })} min={0} fixedDecimals={2} prefix="R$" />
          </Field>

          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-semibold text-ink">Cor</p>
            <div className="flex flex-wrap gap-1.5">
              {COLOR_PALETTE.map((c) => {
                const selected = data.color.toUpperCase() === c.hex && data.colorName === c.name;
                return (
                  <button
                    key={c.name}
                    type="button"
                    title={c.name}
                    aria-label={`Cor ${c.name}`}
                    onClick={() => set({ color: c.hex, colorName: c.name, ...(c.finish && !filament ? { finish: c.finish } : {}) })}
                    className={cn(
                      'h-7 w-7 rounded-full ring-1 ring-black/15 transition-transform hover:scale-110',
                      selected && 'ring-2 ring-primary ring-offset-2',
                    )}
                    style={{ backgroundColor: c.hex }}
                  />
                );
              })}
            </div>
          </div>
          <Field label="Nome da cor" htmlFor="m-color-name" hint="Escolha acima ou digite (ex.: Azul Tiffany).">
            <TextInput
              id="m-color-name"
              placeholder="Ex.: Dourado espelhado"
              value={data.colorName}
              list="m-color-names"
              onChange={(e) => {
                const colorName = e.target.value;
                const preset = COLOR_PALETTE.find((c) => c.name.toLowerCase() === colorName.trim().toLowerCase());
                set(preset ? { colorName, color: preset.hex } : { colorName });
              }}
            />
            <datalist id="m-color-names">
              {COLOR_PALETTE.map((c) => (
                <option key={c.name} value={c.name} />
              ))}
            </datalist>
          </Field>
          <Field label="Cor personalizada" htmlFor="m-color">
            <div className="flex items-center gap-2">
              <input
                id="m-color"
                type="color"
                value={data.color}
                onChange={(e) => {
                  const color = e.target.value.toUpperCase();
                  set({ color, colorName: colorNameForHex(color) || data.colorName });
                }}
                className="h-10 w-12 cursor-pointer rounded-lg border border-surface-border bg-white p-1"
              />
              <span className="font-mono text-xs text-ink-muted">{data.color.toUpperCase()}</span>
            </div>
          </Field>

          {!filament && (
            <Field label="Acabamento (visualização 3D)" htmlFor="m-finish">
              <Select id="m-finish" value={data.finish} onChange={(e) => set({ finish: e.target.value as MaterialFinish })}>
                {(Object.keys(MATERIAL_FINISH_LABEL) as MaterialFinish[]).map((f) => (
                  <option key={f} value={f}>
                    {MATERIAL_FINISH_LABEL[f]}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="sm:col-span-2">
            <Toggle
              checked={data.active}
              onChange={(active) => set({ active })}
              label="Material ativo"
              description={filament ? 'Inativos ficam fora do custo médio.' : 'Inativos não aparecem para seleção no simulador.'}
            />
          </div>
        </div>

        {/* Cálculo automático */}
        <div className="space-y-3 self-start rounded-xl bg-surface-muted p-4 ring-1 ring-surface-border">
          <div className="flex items-center gap-3">
            <MaterialSwatch material={data} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{data.name || 'Novo material'}</p>
              <p className="text-xs text-ink-muted">
                {MATERIAL_TYPE_LABEL[data.type]} ·{' '}
                {filament ? `${formatNumber(data.weightG, 1)} g` : `${formatNumber(data.thicknessMm, 2)} mm`}
                {data.colorName && ` · ${data.colorName}`}
              </p>
            </div>
          </div>
          {filament ? (
            <>
              <div className="rounded-lg bg-white p-3 ring-1 ring-surface-border">
                <p className="text-[11px] font-bold uppercase text-ink-muted">Custo por grama</p>
                <p className="text-2xl font-black tabular-nums text-primary">{formatPreciseCurrency(costPerGram, 4)}</p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {formatCurrency(data.sheetPrice)} ÷ {formatNumber(data.weightG, 1)} g
                </p>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Custo por kg</dt>
                  <dd className="font-semibold tabular-nums">{formatCurrency(costPerGram * 1000)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Peça de 50 g</dt>
                  <dd className="font-semibold tabular-nums">{formatCurrency(costPerGram * 50)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Peso em estoque</dt>
                  <dd className="font-semibold tabular-nums">{formatNumber((data.weightG * data.quantity) / 1000, 2)} kg</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Valor em estoque</dt>
                  <dd className="font-semibold tabular-nums">{formatCurrency(data.sheetPrice * data.quantity)}</dd>
                </div>
              </dl>
            </>
          ) : (
            <>
              <div className="rounded-lg bg-white p-3 ring-1 ring-surface-border">
                <p className="text-[11px] font-bold uppercase text-ink-muted">Custo por cm²</p>
                <p className="text-2xl font-black tabular-nums text-primary">{formatCostPerCm2(costPerCm2)}</p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {formatCurrency(data.sheetPrice)} ÷ {formatNumber(sheetArea, 0)} cm²
                </p>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Custo por m²</dt>
                  <dd className="font-semibold tabular-nums">{formatCurrency(costPerCm2 * 10000)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Peça 10 × 10 cm</dt>
                  <dd className="font-semibold tabular-nums">{formatCurrency(costPerCm2 * 100)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Área da chapa</dt>
                  <dd className="font-semibold tabular-nums">{formatNumber(sheetArea / 10000, 2)} m²</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Valor em estoque</dt>
                  <dd className="font-semibold tabular-nums">{formatCurrency(data.sheetPrice * data.quantity)}</dd>
                </div>
              </dl>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

interface ColorAverage {
  key: string;
  type: MaterialType;
  colorName: string;
  color: string;
  finish: MaterialFinish;
  models: number;
  units: number;
  average: number;
}

/**
 * Custo médio por tipo + cor. Média ponderada pela quantidade em estoque
 * (um modelo com 5 chapas pesa 5× mais que um com 1). Sem estoque conta como 1.
 */
function averagesByColor(list: Material[]): ColorAverage[] {
  const groups = new Map<string, { items: Material[] }>();
  for (const m of list) {
    const colorName = m.colorName.trim() || 'Cor não informada';
    const key = `${m.type}|${colorName.toLowerCase()}`;
    const group = groups.get(key) ?? { items: [] };
    group.items.push({ ...m, colorName });
    groups.set(key, group);
  }
  const typeOrder = Object.keys(MATERIAL_TYPE_LABEL);
  return [...groups.entries()]
    .map(([key, { items }]) => {
      const weightOf = (m: Material) => Math.max(m.quantity, 1);
      const totalWeight = items.reduce((s, m) => s + weightOf(m), 0);
      const first = items[0];
      return {
        key,
        type: first.type,
        colorName: first.colorName,
        color: first.color,
        finish: first.finish,
        models: items.length,
        units: items.reduce((s, m) => s + m.quantity, 0),
        average: items.reduce((s, m) => s + unitCost(m) * weightOf(m), 0) / totalWeight,
      };
    })
    .sort(
      (a, b) =>
        typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type) || a.colorName.localeCompare(b.colorName, 'pt-BR'),
    );
}

export function MateriaisPage() {
  const toast = useToast();
  const materials = useMaterials({ includeInactive: true });
  const [typeFilter, setTypeFilter] = useState<MaterialType | 'todos'>('todos');
  const [showInactive, setShowInactive] = useState(true);
  const [modal, setModal] = useState<{ initial: MaterialInput; id: string | null } | null>(null);
  const [toDelete, setToDelete] = useState<Material | null>(null);

  const filtered = useMemo(
    () =>
      (materials ?? []).filter(
        (m) => (typeFilter === 'todos' || m.type === typeFilter) && (showInactive || m.active),
      ),
    [materials, typeFilter, showInactive],
  );

  const colorAverages = useMemo(() => averagesByColor((materials ?? []).filter((m) => m.active)), [materials]);

  if (!materials) return <LoadingBlock label="Carregando materiais…" />;

  const active = materials.filter((m) => m.active);
  const activeSheets = active.filter((m) => SHEET_TYPES.includes(m.type));
  const activeFilaments = active.filter(isFilament);
  const sheetsInStock = activeSheets.reduce((s, m) => s + m.quantity, 0);
  const rollsInStock = activeFilaments.reduce((s, m) => s + m.quantity, 0);
  const stockValue = active.reduce((s, m) => s + m.sheetPrice * m.quantity, 0);
  const avgOf = (type: MaterialType) => {
    const list = active.filter((m) => m.type === type);
    const weight = list.reduce((s, m) => s + Math.max(m.quantity, 1), 0);
    return weight ? list.reduce((s, m) => s + unitCost(m) * Math.max(m.quantity, 1), 0) / weight : 0;
  };

  const openEdit = (m: Material) => {
    const { id, createdAt: _c, updatedAt: _u, ...rest } = m;
    setModal({ initial: rest, id });
  };

  const newOfFilterType = () =>
    emptyMaterial(typeFilter === 'todos' ? 'acrilico' : typeFilter);

  return (
    <>
      <PageHeader
        area="Área Operacional"
        title="Matéria-Prima & Chapas"
        icon={Layers}
        description="Cadastre as chapas de acrílico e MDF e os filamentos da impressora 3D. O custo por cm² das chapas alimenta o simulador automaticamente."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={Cylinder} onClick={() => setModal({ initial: emptyMaterial('filamento'), id: null })}>
              Novo filamento
            </Button>
            <Button icon={Plus} onClick={() => setModal({ initial: emptyMaterial(), id: null })}>
              Nova chapa
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Materiais ativos" value={active.length} hint={`${materials.length} cadastrados no total`} icon={Layers} tone="secondary" />
        <StatCard
          label="Estoque"
          value={`${formatNumber(sheetsInStock, 0)} ${unitLabel('acrilico', sheetsInStock)}`}
          hint={`${formatNumber(rollsInStock, 0)} ${unitLabel('filamento', rollsInStock)} de filamento`}
          icon={Boxes}
          tone="accent"
        />
        <StatCard label="Valor em estoque" value={formatCurrency(stockValue)} hint="preço × quantidade (ativos)" tone="success" />
        <StatCard
          label="Custo médio filamento"
          value={`${formatPreciseCurrency(avgOf('filamento'), 4)}/g`}
          hint="por grama, todas as cores"
          icon={Cylinder}
          tone="primary"
        />
        <StatCard label="Custo médio acrílico (geral)" value={formatCostPerCm2(avgOf('acrilico'))} hint="por cm², todas as cores" tone="secondary" />
        <StatCard label="Custo médio MDF (geral)" value={formatCostPerCm2(avgOf('mdf'))} hint="por cm², todas as cores" tone="accent" />
      </div>

      <Card className="mt-6">
        <div className="flex items-center gap-2 border-b border-surface-border p-4">
          <Palette size={18} className="text-primary" />
          <div>
            <p className="text-sm font-bold text-ink">Custo médio por material e cor</p>
            <p className="text-xs text-ink-muted">Materiais ativos · média ponderada pela quantidade em estoque</p>
          </div>
        </div>
        {colorAverages.length === 0 ? (
          <p className="p-4 text-sm text-ink-muted">Nenhum material ativo cadastrado.</p>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {colorAverages.map((g) => (
              <div key={g.key} className="flex items-center gap-3 rounded-xl border border-surface-border p-3">
                <MaterialSwatch material={g} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink-muted">
                    {MATERIAL_TYPE_LABEL[g.type]} {g.colorName}
                  </p>
                  <p className="text-base font-extrabold tabular-nums text-ink">
                    {formatUnitCost(g, g.average)}
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    {g.models} {g.models === 1 ? 'modelo' : 'modelos'} · {formatNumber(g.units, 0)} {unitLabel(g.type, g.units)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="mt-6">
        <div className="flex flex-col gap-3 border-b border-surface-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl
            value={typeFilter}
            onChange={setTypeFilter}
            size="sm"
            options={[
              { value: 'todos', label: 'Todos' },
              { value: 'acrilico', label: 'Acrílico' },
              { value: 'mdf', label: 'MDF' },
              { value: 'outros', label: 'Outros' },
              { value: 'filamento', label: 'Filamento' },
            ]}
          />
          <Toggle checked={showInactive} onChange={setShowInactive} label="Mostrar inativos" tone="secondary" />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="Nenhum material neste filtro"
            action={
              <Button icon={Plus} onClick={() => setModal({ initial: newOfFilterType(), id: null })}>
                {typeFilter === 'filamento' ? 'Cadastrar filamento' : 'Cadastrar chapa'}
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px]">
              <thead className="border-b border-surface-border bg-surface-muted/60">
                <tr>
                  <th className="table-head">Material</th>
                  <th className="table-head">Tipo</th>
                  <th className="table-head text-right">Espessura / Peso</th>
                  <th className="table-head text-right">Chapa (L × A)</th>
                  <th className="table-head text-right">Qtd.</th>
                  <th className="table-head text-right">Preço unit.</th>
                  <th className="table-head text-right">Custo</th>
                  <th className="table-head text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {filtered.map((m) => (
                  <tr key={m.id} className={cn('hover:bg-surface-muted/50', !m.active && 'opacity-55')}>
                    <td className="table-cell">
                      <div className="flex items-center gap-3">
                        <MaterialSwatch material={m} />
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">{m.name}</p>
                          <p className="text-xs text-ink-muted">
                            {m.colorName || 'Cor não informada'}
                            {!isFilament(m) && ` · ${MATERIAL_FINISH_LABEL[m.finish]}`}
                            {!m.active && ' · inativo'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell">
                      <Badge tone={TYPE_TONE[m.type]}>{MATERIAL_TYPE_LABEL[m.type]}</Badge>
                    </td>
                    <td className="table-cell text-right tabular-nums">
                      {isFilament(m) ? `${formatNumber(m.weightG, 1)} g` : `${formatNumber(m.thicknessMm, 2)} mm`}
                    </td>
                    <td className="table-cell text-right tabular-nums">
                      {isFilament(m) ? '—' : `${formatNumber(m.sheetWidthCm, 1)} × ${formatNumber(m.sheetHeightCm, 1)} cm`}
                    </td>
                    <td className="table-cell text-right font-semibold tabular-nums">
                      {formatNumber(m.quantity, 0)} <span className="text-xs font-normal text-ink-muted">{unitLabel(m.type, m.quantity)}</span>
                    </td>
                    <td className="table-cell text-right font-semibold tabular-nums">{formatCurrency(m.sheetPrice)}</td>
                    <td className="table-cell text-right">
                      <span className="whitespace-nowrap rounded-md bg-primary-50 px-2 py-1 font-bold tabular-nums text-primary-700">
                        {formatUnitCost(m, unitCost(m))}
                      </span>
                    </td>
                    <td className="table-cell">
                      <div className="flex justify-end gap-0.5">
                        <IconButton icon={Pencil} label="Editar" tone="primary" onClick={() => openEdit(m)} />
                        <IconButton
                          icon={m.active ? EyeOff : Eye}
                          label={m.active ? 'Desativar' : 'Ativar'}
                          onClick={async () => {
                            await repositories.materials.update(m.id, { active: !m.active });
                            toast.info(`${m.name} ${m.active ? 'desativado' : 'ativado'}`);
                          }}
                        />
                        <IconButton icon={Trash} label="Excluir" tone="danger" onClick={() => setToDelete(m)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {modal && (
        <MaterialFormModal
          key={modal.id ?? `novo-${modal.initial.type}`}
          open
          initial={modal.initial}
          editingId={modal.id}
          onClose={() => setModal(null)}
        />
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title={`Excluir ${toDelete?.name ?? ''}?`}
        message="Orçamentos já salvos não são afetados (guardam snapshot do material). Rascunhos no simulador que usam esta chapa precisarão de outro material. Prefira desativar se quiser apenas ocultá-lo."
        confirmLabel="Excluir material"
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          await repositories.materials.remove(toDelete.id);
          toast.success('Material excluído');
          setToDelete(null);
        }}
      />
    </>
  );
}
