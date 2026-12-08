import { describe, expect, it } from 'vitest';
import { buildMaterialModels, modelIdOf, toModelId } from './materialModels';
import { materialCostPerCm2 } from './pricingEngine';
import { basketPieces, boxPieces, defaultBasket, defaultBox, resolveLid } from './shapes';
import type { Material } from './types';

const base: Material = {
  id: 'a',
  name: 'MDF Cru 3mm (compra março)',
  type: 'mdf',
  thicknessMm: 3,
  sheetWidthCm: 100,
  sheetHeightCm: 100,
  sheetPrice: 10, // R$ 0,001/cm²
  quantity: 1,
  weightG: 0,
  color: '#B9875A',
  colorName: 'Cru',
  finish: 'madeira',
  active: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('modelos de material (custo médio)', () => {
  it('junta compras do mesmo modelo e usa a média ponderada pela quantidade', () => {
    const models = buildMaterialModels([
      base,
      { ...base, id: 'b', name: 'MDF Cru 3mm (compra abril)', sheetPrice: 40, quantity: 3 }, // R$ 0,004/cm²
      { ...base, id: 'c', name: 'MDF Cru 6mm', thicknessMm: 6, sheetPrice: 50 },
      { ...base, id: 'f', name: 'PLA', type: 'filamento', weightG: 1000 },
    ]);
    expect(models.map((m) => m.name)).toEqual(['MDF Cru 3mm', 'MDF Cru 6mm']);
    const cru3 = models[0];
    // (0,001 × 1 + 0,004 × 3) / 4 = 0,00325
    expect(materialCostPerCm2(cru3)).toBeCloseTo(0.00325, 8);
    expect(cru3.quantity).toBe(4);
  });

  it('ignora compras inativas quando há ativas', () => {
    const [model] = buildMaterialModels([base, { ...base, id: 'b', sheetPrice: 1000, active: false }]);
    expect(materialCostPerCm2(model)).toBeCloseTo(0.001, 8);
  });

  it('converte o id de uma compra antiga no id do modelo', () => {
    expect(toModelId('a', [base])).toBe(modelIdOf(base));
    expect(toModelId(modelIdOf(base), [base])).toBe(modelIdOf(base));
  });
});

describe('caixa e cesta', () => {
  it('gera fundo, frente/trás e laterais com a área certa', () => {
    const box = { ...defaultBox('m'), widthCm: 20, heightCm: 10, depthCm: 15, withLid: false };
    const pieces = boxPieces(box, []);
    expect(pieces.map((p) => p.label)).toEqual(['Fundo', 'Frente e trás (2×)', 'Laterais (2×)']);
    const area = pieces.reduce((s, p) => s + (p.areaCm2 ?? p.widthCm * p.heightCm), 0);
    expect(area).toBe(20 * 15 + 2 * 20 * 10 + 2 * 15 * 10);
  });

  it('tampa automática = caixa + 2 × espessura + 2 × folga', () => {
    const box = { ...defaultBox('m'), widthCm: 20, depthCm: 15, lidClearanceMm: 1 };
    const lid = resolveLid(box, [{ id: 'm', thicknessMm: 3 }]);
    expect(lid.widthCm).toBe(20.8);
    expect(lid.depthCm).toBe(15.8);
    const labels = boxPieces({ ...box, lidRimCm: 3 }, [{ id: 'm', thicknessMm: 3 }]).map((p) => p.label);
    expect(labels).toContain('Tampa');
    expect(labels).toContain('Aba da tampa — laterais (2×)');
  });

  it('tampa manual usa a medida informada e pode ter outro material', () => {
    const box = { ...defaultBox('m'), lidAuto: false, lidWidthCm: 25, lidDepthCm: 18, lidMaterialId: 'acr', lidRimCm: 0 };
    const lid = boxPieces(box, []).find((p) => p.label === 'Tampa');
    expect(lid).toMatchObject({ widthCm: 25, heightCm: 18, materialId: 'acr' });
  });

  it('cesta com alça central mais alta que as laterais', () => {
    const pieces = basketPieces({ ...defaultBasket('m'), widthCm: 25, heightCm: 10, handleHeightCm: 12 });
    expect(pieces.at(-1)).toMatchObject({ label: 'Alça central', widthCm: 25, heightCm: 22 });
  });
});
