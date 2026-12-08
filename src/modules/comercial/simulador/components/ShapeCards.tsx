import { Box, ShoppingBasket } from 'lucide-react';
import { resolveLid, shapePieces } from '@/domain/shapes';
import type { BasketSpec, BoxSpec, Material, PricingResult, ShapeSpec } from '@/domain/types';
import { formatCurrency, formatNumber } from '@/shared/lib/format';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { Field, NumberInput, Select, Toggle } from '@/shared/ui/Form';
import { MaterialSelect } from './MaterialSelect';

function DimensionInputs<T extends { widthCm: number; heightCm: number; depthCm: number }>({
  prefix,
  value,
  onChange,
}: {
  prefix: string;
  value: T;
  onChange: (patch: Partial<T>) => void;
}) {
  const dims = [
    { key: 'widthCm', label: 'Largura' },
    { key: 'heightCm', label: 'Altura' },
    { key: 'depthCm', label: 'Profundidade' },
  ] as const;
  return (
    <div className="grid grid-cols-3 gap-3">
      {dims.map((d) => (
        <Field key={d.key} label={d.label} htmlFor={`${prefix}-${d.key}`}>
          <NumberInput
            id={`${prefix}-${d.key}`}
            value={value[d.key]}
            onValueChange={(v) => onChange({ [d.key]: v } as Partial<T>)}
            min={0}
            maxDecimals={2}
            suffix="cm"
          />
        </Field>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Caixa                                                               */
/* ------------------------------------------------------------------ */

export function BoxForm({
  box,
  materials,
  onChange,
}: {
  box: BoxSpec;
  materials: Material[];
  onChange: (patch: Partial<BoxSpec>) => void;
}) {
  const lid = resolveLid(box, materials);
  return (
    <div className="space-y-4">
      <Field label="Material da caixa" htmlFor="box-mat">
        <MaterialSelect id="box-mat" value={box.materialId} materials={materials} onChange={(materialId) => onChange({ materialId })} />
      </Field>
      <DimensionInputs prefix="box" value={box} onChange={onChange} />
      <p className="text-[11px] text-ink-muted">Medidas externas. Caixa aberta em cima: fundo + frente/trás + 2 laterais.</p>

      <div className="rounded-lg bg-surface-muted p-3 ring-1 ring-surface-border">
        <Toggle
          checked={box.withLid}
          onChange={(withLid) => onChange({ withLid })}
          label="Com tampa"
          description="A tampa encaixa por fora, por isso é um pouco maior que a caixa."
        />
        {box.withLid && (
          <div className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Material da tampa" htmlFor="lid-mat">
                <MaterialSelect
                  id="lid-mat"
                  value={box.lidMaterialId || box.materialId}
                  materials={materials}
                  onChange={(lidMaterialId) => onChange({ lidMaterialId: lidMaterialId === box.materialId ? '' : lidMaterialId })}
                />
              </Field>
              <Field label="Medida da tampa" htmlFor="lid-auto">
                <Select
                  id="lid-auto"
                  value={box.lidAuto ? 'auto' : 'manual'}
                  onChange={(e) => {
                    const lidAuto = e.target.value === 'auto';
                    // Ao passar para manual, parte da medida automática atual.
                    onChange(lidAuto ? { lidAuto } : { lidAuto, lidWidthCm: lid.widthCm, lidDepthCm: lid.depthCm });
                  }}
                >
                  <option value="auto">Automática (caixa + espessura + folga)</option>
                  <option value="manual">Informar manualmente</option>
                </Select>
              </Field>
            </div>
            <div className={box.lidAuto ? 'grid grid-cols-2 gap-3 sm:grid-cols-4' : 'grid grid-cols-3 gap-3'}>
              {box.lidAuto ? (
                <Field label="Folga por lado" htmlFor="lid-gap" hint="Para encaixar">
                  <NumberInput
                    id="lid-gap"
                    value={box.lidClearanceMm}
                    onValueChange={(lidClearanceMm) => onChange({ lidClearanceMm })}
                    min={0}
                    maxDecimals={2}
                    suffix="mm"
                  />
                </Field>
              ) : null}
              <Field label="Largura da tampa" htmlFor="lid-w">
                <NumberInput
                  id="lid-w"
                  value={lid.widthCm}
                  onValueChange={(lidWidthCm) => onChange({ lidWidthCm })}
                  min={0}
                  maxDecimals={2}
                  suffix="cm"
                  disabled={box.lidAuto}
                />
              </Field>
              <Field label="Profund. da tampa" htmlFor="lid-d">
                <NumberInput
                  id="lid-d"
                  value={lid.depthCm}
                  onValueChange={(lidDepthCm) => onChange({ lidDepthCm })}
                  min={0}
                  maxDecimals={2}
                  suffix="cm"
                  disabled={box.lidAuto}
                />
              </Field>
              <Field label="Altura da aba" htmlFor="lid-rim" hint="0 = tampa reta">
                <NumberInput
                  id="lid-rim"
                  value={box.lidRimCm}
                  onValueChange={(lidRimCm) => onChange({ lidRimCm })}
                  min={0}
                  maxDecimals={2}
                  suffix="cm"
                />
              </Field>
            </div>
            {box.lidAuto && (
              <p className="text-[11px] text-ink-muted">
                Tampa = caixa + 2 × {formatNumber(lid.thicknessMm, 2)} mm (espessura) + 2 × {formatNumber(box.lidClearanceMm, 2)} mm (folga)
                → {formatNumber(lid.widthCm, 2)} × {formatNumber(lid.depthCm, 2)} cm.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cesta                                                               */
/* ------------------------------------------------------------------ */

export function BasketForm({
  basket,
  materials,
  onChange,
}: {
  basket: BasketSpec;
  materials: Material[];
  onChange: (patch: Partial<BasketSpec>) => void;
}) {
  return (
    <div className="space-y-4">
      <Field label="Material da cesta" htmlFor="basket-mat">
        <MaterialSelect id="basket-mat" value={basket.materialId} materials={materials} onChange={(materialId) => onChange({ materialId })} />
      </Field>
      <DimensionInputs prefix="basket" value={basket} onChange={onChange} />
      <p className="text-[11px] text-ink-muted">Medidas externas. Cesta aberta: fundo + frente/trás + 2 laterais.</p>
      <div className="rounded-lg bg-surface-muted p-3 ring-1 ring-surface-border">
        <Toggle
          checked={basket.withHandle}
          onChange={(withHandle) => onChange({ withHandle })}
          label="Com alça central"
          description="Peça central na largura da cesta, mais alta que as laterais."
        />
        {basket.withHandle && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="Altura da alça acima da borda" htmlFor="handle-h">
              <NumberInput
                id="handle-h"
                value={basket.handleHeightCm}
                onValueChange={(handleHeightCm) => onChange({ handleHeightCm })}
                min={0}
                maxDecimals={2}
                suffix="cm"
              />
            </Field>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Lista de peças para corte                                           */
/* ------------------------------------------------------------------ */

export function ShapePiecesCard({
  shape,
  materials,
  result,
}: {
  shape: ShapeSpec;
  materials: Material[];
  result: PricingResult;
}) {
  const pieces = shapePieces(shape, materials);
  const nameOf = (id: string) => materials.find((m) => m.id === id)?.name ?? 'Material não encontrado';
  const totalArea = result.layers.reduce((s, l) => s + l.areaPerPieceCm2, 0);
  const totalCost = result.layers.reduce((s, l) => s + l.costPerPiece, 0);
  return (
    <Card>
      <CardHeader
        icon={shape.kind === 'caixa' ? Box : ShoppingBasket}
        tone="secondary"
        title={shape.kind === 'caixa' ? 'Peças da caixa para corte' : 'Peças da cesta para corte'}
        description="Material calculado pela área de cada peça (com a perda configurada na máquina)."
      />
      <CardBody className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-surface-border bg-surface-muted/60">
              <tr>
                <th className="table-head">Peça</th>
                <th className="table-head">Material</th>
                <th className="table-head text-right">Medida</th>
                <th className="table-head text-right">Área</th>
                <th className="table-head text-right">Custo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {pieces.map((p, i) => {
                const cost = result.layers[i];
                return (
                  <tr key={`${p.label}-${i}`}>
                    <td className="table-cell font-semibold text-ink">
                      {p.label}
                      {p.group === 'tampa' && <span className="ml-1 text-xs font-normal text-secondary-700">tampa</span>}
                    </td>
                    <td className="table-cell text-xs text-ink-muted">{nameOf(p.materialId)}</td>
                    <td className="table-cell whitespace-nowrap text-right tabular-nums">
                      {formatNumber(p.widthCm, 2)} × {formatNumber(p.heightCm, 2)} cm
                    </td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(cost?.areaPerPieceCm2 ?? 0, 1)} cm²</td>
                    <td className="table-cell text-right font-semibold tabular-nums">{formatCurrency(cost?.costPerPiece ?? 0)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-surface-border bg-surface-muted/40">
              <tr>
                <td className="table-cell font-bold" colSpan={3}>
                  Total por {shape.kind === 'caixa' ? 'caixa' : 'cesta'}
                </td>
                <td className="table-cell text-right font-bold tabular-nums">{formatNumber(totalArea, 1)} cm²</td>
                <td className="table-cell text-right font-bold tabular-nums">{formatCurrency(totalCost)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </CardBody>
    </Card>
  );
}
