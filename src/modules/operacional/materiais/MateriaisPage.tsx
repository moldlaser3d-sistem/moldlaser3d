import { useMemo, useState } from 'react';
import { Eye, EyeOff, Layers, Pencil, Plus, Trash } from 'lucide-react';
import {
  DEFAULT_APPEARANCE_BY_TYPE,
  MATERIAL_FINISH_LABEL,
  MATERIAL_TYPE_LABEL,
} from '@/domain/defaults';
import { materialCostPerCm2 } from '@/domain/pricingEngine';
import type { Material, MaterialFinish, MaterialType } from '@/domain/types';
import { repositories, type MaterialInput } from '@/services/database';
import { useMaterials } from '@/services/database/hooks';
import { cn } from '@/shared/lib/cn';
import { formatCostPerCm2, formatCurrency, formatNumber } from '@/shared/lib/format';
import { Badge, type BadgeTone } from '@/shared/ui/Badge';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field, NumberInput, SegmentedControl, Select, TextInput, Toggle } from '@/shared/ui/Form';
import { ConfirmDialog, Modal } from '@/shared/ui/Modal';
import { EmptyState, LoadingBlock, PageHeader, StatCard } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';

const TYPE_TONE: Record<MaterialType, BadgeTone> = { acrilico: 'secondary', mdf: 'accent', outros: 'neutral' };

const COLOR_PRESETS = ['#BFE9F5', '#111827', '#F8FAFC', '#E60067', '#F77F00', '#FACC15', '#22C55E', '#D4AF37', '#C0C0C0', '#B9875A', '#F1F5F9', '#7C3AED'];

const emptyMaterial = (type: MaterialType = 'acrilico'): MaterialInput => ({
  name: '',
  type,
  thicknessMm: 3,
  sheetWidthCm: 100,
  sheetHeightCm: 60,
  sheetPrice: 0,
  ...DEFAULT_APPEARANCE_BY_TYPE[type],
  active: true,
});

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
  const costPerCm2 = materialCostPerCm2(data);
  const sheetArea = data.sheetWidthCm * data.sheetHeightCm;
  const errors = {
    name: !data.name.trim() ? 'Informe o nome do material.' : undefined,
    thickness: data.thicknessMm <= 0 ? 'Maior que zero.' : undefined,
    width: data.sheetWidthCm <= 0 ? 'Maior que zero.' : undefined,
    height: data.sheetHeightCm <= 0 ? 'Maior que zero.' : undefined,
    price: data.sheetPrice <= 0 ? 'Informe o preço pago.' : undefined,
  };
  const valid = !Object.values(errors).some(Boolean);

  const handleSave = async () => {
    setTouched(true);
    if (!valid) return;
    setSaving(true);
    try {
      const payload = { ...data, name: data.name.trim() };
      if (editingId) {
        await repositories.materials.update(editingId, payload);
        toast.success('Material atualizado', 'Orçamentos já salvos mantêm o preço antigo (snapshot).');
      } else {
        await repositories.materials.create(payload);
        toast.success('Material cadastrado', `${payload.name} já está disponível no simulador.`);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editingId ? 'Editar chapa' : 'Nova chapa / matéria-prima'}
      description="O custo por cm² é calculado automaticamente a partir do preço da chapa inteira."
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
              placeholder="Ex.: Acrílico Espelhado Dourado 2mm"
              value={data.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          <Field label="Tipo" htmlFor="m-type">
            <Select
              id="m-type"
              value={data.type}
              onChange={(e) => {
                const type = e.target.value as MaterialType;
                set({ type, ...DEFAULT_APPEARANCE_BY_TYPE[type] });
              }}
            >
              {(Object.keys(MATERIAL_TYPE_LABEL) as MaterialType[]).map((t) => (
                <option key={t} value={t}>
                  {MATERIAL_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Espessura" htmlFor="m-thk" error={touched ? errors.thickness : undefined}>
            <NumberInput id="m-thk" value={data.thicknessMm} onValueChange={(thicknessMm) => set({ thicknessMm })} min={0} maxDecimals={2} suffix="mm" />
          </Field>
          <Field label="Largura da chapa" htmlFor="m-w" error={touched ? errors.width : undefined}>
            <NumberInput id="m-w" value={data.sheetWidthCm} onValueChange={(sheetWidthCm) => set({ sheetWidthCm })} min={0} maxDecimals={1} suffix="cm" />
          </Field>
          <Field label="Altura da chapa" htmlFor="m-h" error={touched ? errors.height : undefined}>
            <NumberInput id="m-h" value={data.sheetHeightCm} onValueChange={(sheetHeightCm) => set({ sheetHeightCm })} min={0} maxDecimals={1} suffix="cm" />
          </Field>
          <Field label="Preço pago na chapa inteira" htmlFor="m-price" className="sm:col-span-2" error={touched ? errors.price : undefined}>
            <NumberInput id="m-price" value={data.sheetPrice} onValueChange={(sheetPrice) => set({ sheetPrice })} min={0} fixedDecimals={2} prefix="R$" />
          </Field>
          <Field label="Acabamento (visualização 3D)" htmlFor="m-finish">
            <Select id="m-finish" value={data.finish} onChange={(e) => set({ finish: e.target.value as MaterialFinish })}>
              {(Object.keys(MATERIAL_FINISH_LABEL) as MaterialFinish[]).map((f) => (
                <option key={f} value={f}>
                  {MATERIAL_FINISH_LABEL[f]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cor aproximada" htmlFor="m-color">
            <div className="flex items-center gap-2">
              <input
                id="m-color"
                type="color"
                value={data.color}
                onChange={(e) => set({ color: e.target.value.toUpperCase() })}
                className="h-10 w-12 cursor-pointer rounded-lg border border-surface-border bg-white p-1"
              />
              <div className="flex flex-wrap gap-1">
                {COLOR_PRESETS.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => set({ color: c })}
                    className={cn('h-5 w-5 rounded-full ring-1 ring-black/10', data.color === c && 'ring-2 ring-primary')}
                    style={{ backgroundColor: c }}
                    aria-label={`Cor ${c}`}
                  />
                ))}
              </div>
            </div>
          </Field>
          <div className="sm:col-span-2">
            <Toggle
              checked={data.active}
              onChange={(active) => set({ active })}
              label="Material ativo"
              description="Inativos não aparecem para seleção no simulador."
            />
          </div>
        </div>

        {/* Cálculo automático */}
        <div className="space-y-3 rounded-xl bg-surface-muted p-4 ring-1 ring-surface-border">
          <div className="flex items-center gap-3">
            <MaterialSwatch material={data} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{data.name || 'Novo material'}</p>
              <p className="text-xs text-ink-muted">
                {MATERIAL_TYPE_LABEL[data.type]} · {formatNumber(data.thicknessMm, 2)} mm
              </p>
            </div>
          </div>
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
          </dl>
        </div>
      </div>
    </Modal>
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

  if (!materials) return <LoadingBlock label="Carregando materiais…" />;

  const active = materials.filter((m) => m.active);
  const avgAcrylic = active.filter((m) => m.type === 'acrilico');
  const avgMdf = active.filter((m) => m.type === 'mdf');
  const avg = (list: Material[]) =>
    list.length ? list.reduce((s, m) => s + materialCostPerCm2(m), 0) / list.length : 0;

  const openEdit = (m: Material) => {
    const { id, createdAt: _c, updatedAt: _u, ...rest } = m;
    setModal({ initial: rest, id });
  };

  return (
    <>
      <PageHeader
        area="Área Operacional"
        title="Matéria-Prima & Chapas"
        icon={Layers}
        description="Cadastre as chapas de acrílico e MDF que você compra. O custo por cm² alimenta o simulador automaticamente."
        actions={
          <Button icon={Plus} onClick={() => setModal({ initial: emptyMaterial(), id: null })}>
            Nova chapa
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Materiais ativos" value={active.length} hint={`${materials.length} cadastrados no total`} icon={Layers} tone="secondary" />
        <StatCard label="Custo médio acrílico" value={formatCostPerCm2(avg(avgAcrylic))} hint="por cm²" tone="secondary" />
        <StatCard label="Custo médio MDF" value={formatCostPerCm2(avg(avgMdf))} hint="por cm²" tone="accent" />
      </div>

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
            ]}
          />
          <Toggle checked={showInactive} onChange={setShowInactive} label="Mostrar inativos" tone="secondary" />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="Nenhum material neste filtro"
            action={
              <Button icon={Plus} onClick={() => setModal({ initial: emptyMaterial(typeFilter === 'todos' ? 'acrilico' : typeFilter), id: null })}>
                Cadastrar chapa
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-surface-border bg-surface-muted/60">
                <tr>
                  <th className="table-head">Material</th>
                  <th className="table-head">Tipo</th>
                  <th className="table-head text-right">Espessura</th>
                  <th className="table-head text-right">Chapa (L × A)</th>
                  <th className="table-head text-right">Preço chapa</th>
                  <th className="table-head text-right">Custo / cm²</th>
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
                            {MATERIAL_FINISH_LABEL[m.finish]}
                            {!m.active && ' · inativo'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell">
                      <Badge tone={TYPE_TONE[m.type]}>{MATERIAL_TYPE_LABEL[m.type]}</Badge>
                    </td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(m.thicknessMm, 2)} mm</td>
                    <td className="table-cell text-right tabular-nums">
                      {formatNumber(m.sheetWidthCm, 1)} × {formatNumber(m.sheetHeightCm, 1)} cm
                    </td>
                    <td className="table-cell text-right font-semibold tabular-nums">{formatCurrency(m.sheetPrice)}</td>
                    <td className="table-cell text-right">
                      <span className="rounded-md bg-primary-50 px-2 py-1 font-bold tabular-nums text-primary-700">
                        {formatCostPerCm2(materialCostPerCm2(m))}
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
          key={modal.id ?? 'novo'}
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
