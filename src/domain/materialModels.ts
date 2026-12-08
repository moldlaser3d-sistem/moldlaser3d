/**
 * Modelos de material para orçamento.
 *
 * O mesmo modelo (ex.: "MDF Cru 3mm") pode ser comprado várias vezes, com preços
 * diferentes. No simulador não escolhemos uma compra específica: escolhemos o
 * MODELO, e o custo usado é a MÉDIA ponderada pela quantidade em estoque — assim
 * ninguém fica tentado a orçar com a chapa mais barata.
 */
import { MATERIAL_TYPE_LABEL, isSheetMaterial } from './defaults';
import type { Material } from './types';

export const MODEL_ID_PREFIX = 'modelo:';

export const isModelId = (id: string): boolean => id.startsWith(MODEL_ID_PREFIX);

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const thicknessKey = (mm: number) => String(Math.round(mm * 100) / 100);

/** Id estável do modelo a que um material pertence (tipo + cor + espessura). */
export function modelIdOf(m: Pick<Material, 'type' | 'colorName' | 'name' | 'thicknessMm'>): string {
  // Sem nome de cor, cada cadastro vira um modelo próprio pelo nome.
  const color = m.colorName?.trim() ? normalize(m.colorName) : `nome:${normalize(m.name)}`;
  return `${MODEL_ID_PREFIX}${m.type}|${color}|${thicknessKey(m.thicknessMm)}`;
}

const formatMm = (mm: number) => `${mm.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}mm`;

/** Nome exibido do modelo, ex.: "MDF Cru 3mm", "Acrílico Dourado espelhado 2mm". */
export function modelName(m: Pick<Material, 'type' | 'colorName' | 'name' | 'thicknessMm'>): string {
  if (!m.colorName?.trim()) return m.name;
  return `${MATERIAL_TYPE_LABEL[m.type]} ${m.colorName.trim()} ${formatMm(m.thicknessMm)}`;
}

const weight = (m: Material) => Math.max(m.quantity ?? 1, 1);
const costPerCm2 = (m: Material) => {
  const area = m.sheetWidthCm * m.sheetHeightCm;
  return area > 0 ? m.sheetPrice / area : 0;
};

/**
 * Agrupa as chapas cadastradas em modelos. Cada modelo é devolvido como um
 * `Material` "virtual": o preço da chapa é ajustado para que o custo por cm²
 * seja a média ponderada das compras ativas do modelo.
 * Modelos sem nenhuma compra ativa saem como inativos (só aparecem se já usados).
 */
export function buildMaterialModels(materials: ReadonlyArray<Material>): Material[] {
  const groups = new Map<string, Material[]>();
  for (const m of materials) {
    if (!isSheetMaterial(m)) continue;
    const id = modelIdOf(m);
    groups.set(id, [...(groups.get(id) ?? []), m]);
  }

  return [...groups.entries()]
    .map(([id, all]) => {
      const active = all.filter((m) => m.active);
      const items = active.length ? active : all;
      const totalWeight = items.reduce((s, m) => s + weight(m), 0);
      const avgCostPerCm2 = items.reduce((s, m) => s + costPerCm2(m) * weight(m), 0) / totalWeight;
      // Chapa de referência (para estimar nº de chapas): a de maior estoque.
      const ref = [...items].sort((a, b) => weight(b) - weight(a))[0];
      const area = ref.sheetWidthCm * ref.sheetHeightCm;
      const updatedAt = items.map((m) => m.updatedAt).sort().at(-1) ?? ref.updatedAt;
      const model: Material = {
        ...ref,
        id,
        name: modelName(ref),
        sheetPrice: avgCostPerCm2 * area,
        quantity: items.reduce((s, m) => s + (m.quantity ?? 0), 0),
        active: active.length > 0,
        updatedAt,
      };
      return model;
    })
    .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'pt-BR'));
}

/**
 * Converte o id de um cadastro antigo (compra específica) no id do modelo.
 * Ids que já são de modelo, ou desconhecidos, voltam como estão.
 */
export function toModelId(materialId: string, materials: ReadonlyArray<Material>): string {
  if (!materialId || isModelId(materialId)) return materialId;
  const raw = materials.find((m) => m.id === materialId);
  return raw ? modelIdOf(raw) : materialId;
}
