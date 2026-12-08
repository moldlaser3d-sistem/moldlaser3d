import { MATERIAL_TYPE_LABEL } from '@/domain/defaults';
import { materialCostPerCm2 } from '@/domain/pricingEngine';
import type { Material, MaterialType } from '@/domain/types';
import { formatCostPerCm2 } from '@/shared/lib/format';
import { Select } from '@/shared/ui/Form';

/**
 * Seleção do MODELO de chapa (ex.: "MDF Cru 3mm"). Compras repetidas do mesmo
 * modelo aparecem uma vez só, com o custo médio por cm².
 */
export function MaterialSelect({
  value,
  materials,
  onChange,
  id,
  emptyLabel = 'Selecione um material…',
}: {
  value: string;
  materials: Material[];
  onChange: (id: string) => void;
  id: string;
  /** Se informado, oferece uma opção vazia com este texto (valor ''). */
  emptyLabel?: string;
}) {
  const groups = (Object.keys(MATERIAL_TYPE_LABEL) as MaterialType[])
    .map((type) => ({
      type,
      items: materials.filter((m) => m.type === type && (m.active || m.id === value)),
    }))
    .filter((g) => g.items.length > 0);
  const exists = materials.some((m) => m.id === value);

  return (
    <Select id={id} value={exists ? value : ''} onChange={(e) => onChange(e.target.value)}>
      {!exists && <option value="">{emptyLabel}</option>}
      {groups.map((g) => (
        <optgroup key={g.type} label={MATERIAL_TYPE_LABEL[g.type]}>
          {g.items.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} — média {formatCostPerCm2(materialCostPerCm2(m))}/cm²
              {!m.active ? ' (sem estoque ativo)' : ''}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}
