/**
 * Caixas e cestas: transforma medidas (largura × altura × profundidade) na lista
 * de peças para corte. Cada peça vira uma camada do motor de cálculo, então o
 * custo de material sai exatamente da área cortada.
 */
import type { BasketSpec, BoxSpec, MaterialPricingData, PricingLayer, ShapeSpec } from './types';

export interface ShapePiece extends PricingLayer {
  /** Quantas peças iguais (ex.: 2 laterais). A área já considera todas. */
  count: number;
  group: 'caixa' | 'tampa' | 'cesta';
}

const piece = (
  group: ShapePiece['group'],
  label: string,
  materialId: string,
  widthCm: number,
  heightCm: number,
  count = 1,
): ShapePiece => ({
  group,
  label: count > 1 ? `${label} (${count}×)` : label,
  materialId,
  widthCm,
  heightCm,
  count,
  ...(count > 1 ? { areaCm2: widthCm * heightCm * count } : {}),
});

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Medida da tampa: automática (caixa + 2 × espessura + 2 × folga) ou a informada. */
export function resolveLid(
  box: BoxSpec,
  materials: ReadonlyArray<Pick<MaterialPricingData, 'id' | 'thicknessMm'>>,
): { widthCm: number; depthCm: number; materialId: string; thicknessMm: number } {
  const materialId = box.lidMaterialId || box.materialId;
  const thicknessMm = materials.find((m) => m.id === materialId)?.thicknessMm ?? 3;
  if (!box.lidAuto) return { widthCm: box.lidWidthCm, depthCm: box.lidDepthCm, materialId, thicknessMm };
  const extraCm = (2 * thicknessMm + 2 * box.lidClearanceMm) / 10;
  return { widthCm: round2(box.widthCm + extraCm), depthCm: round2(box.depthCm + extraCm), materialId, thicknessMm };
}

export function boxPieces(box: BoxSpec, materials: ReadonlyArray<Pick<MaterialPricingData, 'id' | 'thicknessMm'>>): ShapePiece[] {
  const { materialId: m, widthCm: w, heightCm: h, depthCm: d } = box;
  const pieces = [
    piece('caixa', 'Fundo', m, w, d),
    piece('caixa', 'Frente e trás', m, w, h, 2),
    piece('caixa', 'Laterais', m, d, h, 2),
  ];
  if (box.withLid) {
    const lid = resolveLid(box, materials);
    pieces.push(piece('tampa', 'Tampa', lid.materialId, lid.widthCm, lid.depthCm));
    if (box.lidRimCm > 0) {
      pieces.push(
        piece('tampa', 'Aba da tampa — frente e trás', lid.materialId, lid.widthCm, box.lidRimCm, 2),
        piece('tampa', 'Aba da tampa — laterais', lid.materialId, lid.depthCm, box.lidRimCm, 2),
      );
    }
  }
  return pieces;
}

export function basketPieces(basket: BasketSpec): ShapePiece[] {
  const { materialId: m, widthCm: w, heightCm: h, depthCm: d } = basket;
  const pieces = [
    piece('cesta', 'Fundo', m, w, d),
    piece('cesta', 'Frente e trás', m, w, h, 2),
    piece('cesta', 'Laterais', m, d, h, 2),
  ];
  if (basket.withHandle && basket.handleHeightCm > 0) {
    pieces.push(piece('cesta', 'Alça central', m, w, round2(h + basket.handleHeightCm)));
  }
  return pieces;
}

export function shapePieces(
  shape: ShapeSpec,
  materials: ReadonlyArray<Pick<MaterialPricingData, 'id' | 'thicknessMm'>>,
): ShapePiece[] {
  return shape.kind === 'caixa' ? boxPieces(shape, materials) : basketPieces(shape);
}

/** Peças → camadas do motor (sem os campos auxiliares). */
export function shapeLayers(
  shape: ShapeSpec,
  materials: ReadonlyArray<Pick<MaterialPricingData, 'id' | 'thicknessMm'>>,
): PricingLayer[] {
  return shapePieces(shape, materials).map(({ count: _c, group: _g, ...layer }) => layer);
}

const cm = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** Descrição curta para o cliente, ex.: "Caixa 20 × 10 × 15 cm (L × A × P) com tampa". */
export function describeShape(shape: ShapeSpec): string {
  const dims = `${cm(shape.widthCm)} × ${cm(shape.heightCm)} × ${cm(shape.depthCm)} cm (L × A × P)`;
  if (shape.kind === 'caixa') return `Caixa ${dims}${shape.withLid ? ' com tampa' : ''}`;
  return `Cesta ${dims}${shape.withHandle && shape.handleHeightCm > 0 ? ' com alça' : ''}`;
}

export function defaultBox(materialId: string): BoxSpec {
  return {
    kind: 'caixa',
    materialId,
    widthCm: 20,
    heightCm: 10,
    depthCm: 15,
    withLid: true,
    lidMaterialId: '',
    lidAuto: true,
    lidWidthCm: 20.8,
    lidDepthCm: 15.8,
    lidRimCm: 3,
    lidClearanceMm: 1,
  };
}

export function defaultBasket(materialId: string): BasketSpec {
  return {
    kind: 'cesta',
    materialId,
    widthCm: 25,
    heightCm: 10,
    depthCm: 18,
    withHandle: true,
    handleHeightCm: 12,
  };
}
