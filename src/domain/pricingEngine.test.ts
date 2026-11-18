import { describe, expect, it } from 'vitest';
import { DEFAULT_FINANCIAL_SETTINGS, DEFAULT_MACHINE_SETTINGS } from './defaults';
import { parseDuration, parseJobPayload, SAMPLE_JOB_PAYLOAD } from './integration/jobPayload';
import {
  calculatePricing,
  computeMachineCost,
  computeMarkupDivisor,
  materialCostPerCm2,
} from './pricingEngine';
import type { FinancialSettings, MachineSettings, MaterialPricingData, PricingContext, PricingInput } from './types';

const acrilico: MaterialPricingData = {
  id: 'acr',
  name: 'Acrílico Cristal 3mm',
  type: 'acrilico',
  thicknessMm: 3,
  sheetWidthCm: 100,
  sheetHeightCm: 50,
  sheetPrice: 100, // 0,02 R$/cm²
};

const mdf: MaterialPricingData = {
  id: 'mdf',
  name: 'MDF Cru 3mm',
  type: 'mdf',
  thicknessMm: 3,
  sheetWidthCm: 90,
  sheetHeightCm: 60,
  sheetPrice: 12.9,
};

/** Máquina simplificada: custo fixo de R$ 0,10/min via override. */
const machine: MachineSettings = {
  ...DEFAULT_MACHINE_SETTINGS,
  costPerMinuteOverride: 0.1,
  wasteFactorPercent: 10,
  laborHourlyRate: 60, // R$ 1/min
};

const financial: FinancialSettings = {
  ...DEFAULT_FINANCIAL_SETTINGS,
  markupMode: 'divisor',
  dasPercent: 5,
  paymentFeePercent: 5,
  otherVariablePercent: 0,
  desiredMarginPercent: 30,
  minimumOrderValue: 30,
  lowMarginAlertPercent: 15,
};

const ctx: PricingContext = { materials: [acrilico, mdf], machine, financial };

const baseInput: PricingInput = {
  quantity: 10,
  layers: [{ materialId: 'acr', widthCm: 10, heightCm: 10 }],
  machineTimeSeconds: 120, // 2 min/peça
  finishingMinutesPerPiece: 1,
  setupMinutes: 10,
  extraCosts: 5,
  discountPercent: 0,
  applyMinimumOrder: true,
};

describe('funções auxiliares', () => {
  it('calcula custo por cm²', () => {
    expect(materialCostPerCm2(acrilico)).toBeCloseTo(0.02, 6);
  });

  it('soma os componentes da máquina em R$/min', () => {
    const cost = computeMachineCost({ ...DEFAULT_MACHINE_SETTINGS, costPerMinuteOverride: null });
    // 1,80 + 0,70 + 0,50 + 1,50 + 1,425 = 5,925 R$/h
    expect(cost.calculatedPerHour).toBeCloseTo(5.925, 6);
    expect(cost.effectivePerMinute).toBeCloseTo(5.925 / 60, 6);
    expect(cost.isOverridden).toBe(false);
  });

  it('aplica a fórmula do markup divisor', () => {
    expect(computeMarkupDivisor(10, 30)).toBeCloseTo(0.6, 6);
  });

  it('converte duração do LightBurn', () => {
    expect(parseDuration('00:06:40')).toBe(400);
    expect(parseDuration('2:30')).toBe(150);
    expect(parseDuration('abc')).toBeNull();
  });
});

describe('calculatePricing', () => {
  const r = calculatePricing(baseInput, ctx);

  it('calcula custos de produção', () => {
    // Material: 100 cm² × 1,10 × 0,02 × 10 = 22,00
    expect(r.costs.material).toBe(22);
    // Máquina: 2 min × 10 × 0,10 = 2,00
    expect(r.costs.machine).toBe(2);
    // Mão de obra: (10 + 1×10) min × R$ 1/min = 20,00
    expect(r.costs.labor).toBe(20);
    expect(r.costs.extras).toBe(5);
    expect(r.costs.production).toBe(49);
  });

  it('forma o preço pelo markup divisor', () => {
    // 49 ÷ 0,6 = 81,666… → unitário 8,17 (arredondado p/ cima) → total 81,70
    expect(r.markup.divisor).toBeCloseTo(0.6, 6);
    expect(r.pricing.unitPrice).toBe(8.17);
    expect(r.pricing.finalPrice).toBe(81.7);
    expect(r.markup.priceByMultiplier).toBe(122.5);
  });

  it('fecha o Raio-X exatamente no preço final', () => {
    const total = r.breakdown.reduce((s, b) => s + b.value, 0);
    expect(total).toBeCloseTo(r.pricing.finalPrice, 6);
    expect(r.outcome.taxes).toBe(8.17);
    expect(r.outcome.netProfit).toBe(24.53);
    expect(r.outcome.marginStatus).toBe('saudavel');
  });

  it('aplica o pedido mínimo e permite override manual', () => {
    const small: PricingInput = { ...baseInput, quantity: 1, setupMinutes: 0, finishingMinutesPerPiece: 0, extraCosts: 0 };
    const withMin = calculatePricing(small, ctx);
    expect(withMin.pricing.minimumApplied).toBe(true);
    expect(withMin.pricing.finalPrice).toBe(30);

    const override = calculatePricing({ ...small, applyMinimumOrder: false }, ctx);
    expect(override.pricing.minimumApplied).toBe(false);
    expect(override.pricing.belowMinimum).toBe(true);
    expect(override.pricing.finalPrice).toBeLessThan(30);
    expect(override.warnings.some((w) => w.code === 'BELOW_MINIMUM_ORDER')).toBe(true);
  });

  it('mostra o impacto do desconto na margem', () => {
    const discounted = calculatePricing({ ...baseInput, discountPercent: 25 }, ctx);
    expect(discounted.outcome.netMarginPercent).toBeLessThan(r.outcome.netMarginPercent);
    expect(discounted.outcome.marginStatus).toBe('baixa');
    // Break-even: 49 ÷ 0,9 = 54,44 → desconto máximo ≈ 33,3%
    expect(r.reference.maxDiscountBeforeLoss).toBeCloseTo(33.33, 1);

    const loss = calculatePricing({ ...baseInput, discountPercent: 40 }, ctx);
    expect(loss.outcome.marginStatus).toBe('prejuizo');
    expect(loss.isValid).toBe(false);
  });

  it('cai para o multiplicador quando o divisor é inválido', () => {
    const bad = calculatePricing(baseInput, { ...ctx, financial: { ...financial, desiredMarginPercent: 95 } });
    expect(bad.markup.divisorValid).toBe(false);
    expect(bad.markup.appliedMode).toBe('multiplicador');
    expect(bad.warnings.some((w) => w.code === 'INVALID_DIVISOR')).toBe(true);
  });

  it('soma múltiplas camadas', () => {
    const multi = calculatePricing(
      { ...baseInput, layers: [...baseInput.layers, { materialId: 'mdf', widthCm: 10, heightCm: 10 }] },
      ctx,
    );
    expect(multi.layers).toHaveLength(2);
    expect(multi.costs.material).toBeGreaterThan(r.costs.material);
  });

  it('sinaliza material inexistente', () => {
    const missing = calculatePricing({ ...baseInput, layers: [{ materialId: 'x', widthCm: 5, heightCm: 5 }] }, ctx);
    expect(missing.isValid).toBe(false);
    expect(missing.warnings[0].code).toBe('MATERIAL_NOT_FOUND');
  });
});

describe('parseJobPayload (integração estilo LightBurn)', () => {
  it('converte o exemplo em mm para PricingInput em cm', () => {
    const parsed = parseJobPayload(SAMPLE_JOB_PAYLOAD, [acrilico, mdf], {
      setupMinutes: 15,
      extraCosts: 0,
      applyMinimumOrder: true,
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.job.input.machineTimeSeconds).toBe(400);
    expect(parsed.job.input.layers[0]).toMatchObject({ materialId: 'mdf', widthCm: 18, heightCm: 12 });
    expect(parsed.job.input.layers[1]).toMatchObject({ materialId: 'acr', areaCm2: 142 });
    expect(parsed.job.client.phone).toBe('21988776655');
    expect(calculatePricing(parsed.job.input, ctx).isValid).toBe(true);
  });

  it('rejeita payload inválido', () => {
    const parsed = parseJobPayload('{ "schema": "outro", "job": { "layers": [] } }', [acrilico], {
      setupMinutes: 0,
      extraCosts: 0,
      applyMinimumOrder: true,
    });
    expect(parsed.ok).toBe(false);
  });
});
