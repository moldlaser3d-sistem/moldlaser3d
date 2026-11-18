/**
 * SIGMOL — Motor de Precificação (pricingEngine)
 * ------------------------------------------------
 * Funções PURAS: sem React, sem banco, sem efeitos colaterais.
 *
 * Recebe um `PricingInput` (o mesmo payload que, no futuro, será enviado pelo
 * software de desenho/controle estilo LightBurn) + um `PricingContext`
 * (materiais e parâmetros) e devolve o detalhamento completo de custos,
 * markup, preço final, lucro e o "Raio-X" do orçamento.
 *
 * Fórmulas principais
 *   Área c/ perda        = área da peça × (1 + perda%)
 *   Custo matéria-prima  = Σ camadas (área c/ perda × custo/cm²) × quantidade
 *   Custo máquina        = (tempo LightBurn/peça × quantidade) × R$/min
 *   Mão de obra          = (setup + acabamento/peça × quantidade) ÷ 60 × R$/h
 *   Custo de produção    = matéria-prima + máquina + mão de obra + insumos
 *   Markup divisor       = (100 − (despesas variáveis% + margem desejada%)) ÷ 100
 *   Preço sugerido       = custo de produção ÷ markup divisor   (ou × multiplicador)
 *   Impostos/taxas       = preço final × despesas variáveis%
 *   Lucro líquido        = preço final − custo de produção − impostos/taxas
 */

import { ceilCents, clamp, formatBRL, nonNegative, roundMoney, safeDiv } from './money';
import type {
  BreakdownSlice,
  FinancialSettings,
  LayerCostBreakdown,
  MachineCostBreakdown,
  MachineSettings,
  MarginStatus,
  MarkupMode,
  MaterialPricingData,
  PricingContext,
  PricingInput,
  PricingResult,
  PricingWarning,
} from './types';

export const PRICING_ENGINE_VERSION = '1.0.0';

/* ------------------------------------------------------------------ */
/* Funções auxiliares reutilizáveis (também usadas pelas telas de config) */
/* ------------------------------------------------------------------ */

/** Custo do material por cm² = preço da chapa ÷ (largura × altura). */
export function materialCostPerCm2(
  material: Pick<MaterialPricingData, 'sheetWidthCm' | 'sheetHeightCm' | 'sheetPrice'>,
): number {
  return safeDiv(nonNegative(material.sheetPrice), nonNegative(material.sheetWidthCm) * nonNegative(material.sheetHeightCm));
}

/** Custo operacional da máquina: soma de depreciação, tubo, óticas, manutenção e energia. */
export function computeMachineCost(machine: MachineSettings): MachineCostBreakdown {
  const perHour = {
    depreciacao: safeDiv(machine.machineValue, machine.machineLifeHours),
    tubo: safeDiv(machine.tubeCost, machine.tubeLifeHours),
    oticas: safeDiv(machine.opticsCost, machine.opticsLifeHours),
    manutencao: safeDiv(machine.maintenanceMonthly, machine.monthlyOperatingHours),
    energia: nonNegative(machine.powerKw) * nonNegative(machine.energyTariffKwh),
  };
  const calculatedPerHour = Object.values(perHour).reduce((sum, v) => sum + v, 0);
  const calculatedPerMinute = calculatedPerHour / 60;
  const override = machine.costPerMinuteOverride;
  const isOverridden = typeof override === 'number' && Number.isFinite(override) && override >= 0;
  return {
    perHour,
    calculatedPerHour,
    calculatedPerMinute,
    effectivePerMinute: isOverridden ? (override as number) : calculatedPerMinute,
    isOverridden,
  };
}

/** Despesas variáveis totais (%) = DAS proporcional + maquininha/PIX + outras. */
export function computeVariableExpensesPercent(financial: FinancialSettings): number {
  return (
    nonNegative(financial.dasPercent) +
    nonNegative(financial.paymentFeePercent) +
    nonNegative(financial.otherVariablePercent)
  );
}

/** Markup divisor = (100 − (taxas% + margem%)) ÷ 100. */
export function computeMarkupDivisor(variableExpensesPercent: number, desiredMarginPercent: number): number {
  return (100 - (variableExpensesPercent + desiredMarginPercent)) / 100;
}

/** DAS MEI proporcional (%) = DAS mensal ÷ faturamento médio mensal × 100. */
export function computeProportionalDasPercent(dasMonthlyValue: number, averageMonthlyRevenue: number): number {
  return safeDiv(dasMonthlyValue, averageMonthlyRevenue) * 100;
}

/** O divisor precisa deixar ao menos 1% para cobrir o custo; abaixo disso a conta explode. */
const MIN_VALID_DIVISOR = 0.01;

/** Preço de venda para um custo, aplicando o método configurado (útil para prévias). */
export function priceForCost(
  cost: number,
  financial: FinancialSettings,
): { price: number; appliedMode: MarkupMode; divisor: number | null } {
  const variable = computeVariableExpensesPercent(financial);
  const divisor = computeMarkupDivisor(variable, nonNegative(financial.desiredMarginPercent));
  if (financial.markupMode === 'divisor' && divisor > MIN_VALID_DIVISOR) {
    return { price: cost / divisor, appliedMode: 'divisor', divisor };
  }
  return {
    price: cost * (financial.markupMultiplier > 0 ? financial.markupMultiplier : 1),
    appliedMode: 'multiplicador',
    divisor: divisor > MIN_VALID_DIVISOR ? divisor : null,
  };
}

function pieceFitsSheet(widthCm: number, heightCm: number, sheet: MaterialPricingData): boolean {
  const pieceMax = Math.max(widthCm, heightCm);
  const pieceMin = Math.min(widthCm, heightCm);
  const sheetMax = Math.max(sheet.sheetWidthCm, sheet.sheetHeightCm);
  const sheetMin = Math.min(sheet.sheetWidthCm, sheet.sheetHeightCm);
  return pieceMax <= sheetMax && pieceMin <= sheetMin;
}

/* ------------------------------------------------------------------ */
/* Motor principal                                                     */
/* ------------------------------------------------------------------ */

export function calculatePricing(input: PricingInput, context: PricingContext): PricingResult {
  const { machine, financial } = context;
  const warnings: PricingWarning[] = [];

  // 1. Quantidade -----------------------------------------------------
  const rawQty = Math.floor(Number(input.quantity));
  const quantityValid = Number.isFinite(rawQty) && rawQty >= 1;
  const quantity = quantityValid ? rawQty : 1;
  if (!quantityValid) {
    warnings.push({ code: 'INVALID_QUANTITY', severity: 'error', message: 'Informe uma quantidade de peças maior ou igual a 1.' });
  }

  // 2. Matéria-prima por camada ---------------------------------------
  const wasteFactor = nonNegative(machine.wasteFactorPercent) / 100;
  const materialById = new Map(context.materials.map((m) => [m.id, m]));

  if (input.layers.length === 0) {
    warnings.push({ code: 'NO_LAYERS', severity: 'error', message: 'Adicione ao menos uma camada/material à peça.' });
  }

  const layers: LayerCostBreakdown[] = input.layers.map((layer, index) => {
    const material = materialById.get(layer.materialId);
    const width = nonNegative(layer.widthCm);
    const height = nonNegative(layer.heightCm);
    const area = nonNegative(layer.areaCm2) > 0 ? nonNegative(layer.areaCm2) : width * height;

    if (!material) {
      warnings.push({
        code: 'MATERIAL_NOT_FOUND',
        severity: 'error',
        message: `Camada ${index + 1}: selecione um material cadastrado.`,
      });
    }
    if (area <= 0) {
      warnings.push({
        code: 'INVALID_DIMENSIONS',
        severity: 'error',
        message: `Camada ${index + 1}: informe largura e altura maiores que zero.`,
      });
    }
    if (material && width > 0 && height > 0 && !pieceFitsSheet(width, height, material)) {
      warnings.push({
        code: 'LAYER_LARGER_THAN_SHEET',
        severity: 'warning',
        message: `Camada ${index + 1}: a peça (${width} × ${height} cm) é maior que a chapa de ${material.name} (${material.sheetWidthCm} × ${material.sheetHeightCm} cm).`,
      });
    }

    const costPerCm2 = material ? materialCostPerCm2(material) : 0;
    const areaWithWaste = area * (1 + wasteFactor);
    const costPerPiece = areaWithWaste * costPerCm2;
    const sheetArea = material ? material.sheetWidthCm * material.sheetHeightCm : 0;

    return {
      index,
      materialId: layer.materialId,
      materialName: material?.name ?? 'Material não encontrado',
      thicknessMm: material?.thicknessMm ?? 0,
      areaPerPieceCm2: area,
      areaWithWastePerPieceCm2: areaWithWaste,
      costPerCm2,
      costPerPiece,
      totalCost: costPerPiece * quantity,
      sheetsEstimate: safeDiv(areaWithWaste * quantity, sheetArea),
      missingMaterial: !material,
    };
  });

  // 3. Máquina, mão de obra e insumos ---------------------------------
  const machineCost = computeMachineCost(machine);
  const machineMinutes = (nonNegative(input.machineTimeSeconds) / 60) * quantity;
  if (machineMinutes === 0) {
    warnings.push({
      code: 'ZERO_MACHINE_TIME',
      severity: 'info',
      message: 'Tempo de corte/gravação zerado: informe o tempo estimado pelo LightBurn.',
    });
  }
  const laborMinutes = nonNegative(input.setupMinutes) + nonNegative(input.finishingMinutesPerPiece) * quantity;

  const materialCost = roundMoney(layers.reduce((sum, l) => sum + l.totalCost, 0));
  const machineTotal = roundMoney(machineMinutes * machineCost.effectivePerMinute);
  const laborTotal = roundMoney((laborMinutes / 60) * nonNegative(machine.laborHourlyRate));
  const extrasTotal = roundMoney(nonNegative(input.extraCosts));
  const production = roundMoney(materialCost + machineTotal + laborTotal + extrasTotal);

  // 4. Markup -----------------------------------------------------------
  const variablePercent = computeVariableExpensesPercent(financial);
  const divisorRaw = computeMarkupDivisor(variablePercent, nonNegative(financial.desiredMarginPercent));
  const divisorValid = divisorRaw > MIN_VALID_DIVISOR;
  const multiplier = financial.markupMultiplier > 0 ? financial.markupMultiplier : 1;
  const priceByDivisor = divisorValid ? production / divisorRaw : null;
  const priceByMultiplier = production * multiplier;

  let appliedMode: MarkupMode = financial.markupMode;
  if (appliedMode === 'divisor' && !divisorValid) {
    appliedMode = 'multiplicador';
    warnings.push({
      code: 'INVALID_DIVISOR',
      severity: 'error',
      message: `Taxas (${variablePercent.toFixed(2)}%) + margem desejada (${financial.desiredMarginPercent}%) somam 100% ou mais. Usando o markup multiplicador (${multiplier}×) até corrigir.`,
    });
  }
  const suggestedPrice = appliedMode === 'divisor' && priceByDivisor !== null ? priceByDivisor : priceByMultiplier;

  // 5. Desconto e pedido mínimo ---------------------------------------
  const discountPercent = clamp(Number(input.discountPercent) || 0, 0, 100);
  const discountValue = suggestedPrice * (discountPercent / 100);
  const priceAfterDiscount = suggestedPrice - discountValue;
  const minimumOrderValue = nonNegative(financial.minimumOrderValue);
  const belowMinimum = minimumOrderValue > 0 && priceAfterDiscount < minimumOrderValue;
  const minimumApplied = belowMinimum && input.applyMinimumOrder;

  if (minimumApplied) {
    warnings.push({
      code: 'MINIMUM_ORDER_APPLIED',
      severity: 'info',
      message: `O cálculo (${formatBRL(priceAfterDiscount)}) ficou abaixo do pedido mínimo: aplicado ${formatBRL(minimumOrderValue)}.`,
    });
  } else if (belowMinimum) {
    warnings.push({
      code: 'BELOW_MINIMUM_ORDER',
      severity: 'warning',
      message: `Valor abaixo do pedido mínimo de ${formatBRL(minimumOrderValue)} (override manual ativo).`,
    });
  }

  const rawFinal = minimumApplied ? minimumOrderValue : priceAfterDiscount;
  // Preço unitário arredondado para cima ao centavo; total = unitário × quantidade.
  const unitPrice = ceilCents(rawFinal / quantity);
  const finalPrice = roundMoney(unitPrice * quantity);

  // 6. Resultado ---------------------------------------------------------
  const taxes = roundMoney(finalPrice * (variablePercent / 100));
  const netProfit = roundMoney(finalPrice - production - taxes);
  const netMarginPercent = finalPrice > 0 ? (netProfit / finalPrice) * 100 : 0;
  const alertMargin = nonNegative(financial.lowMarginAlertPercent);

  let marginStatus: MarginStatus = 'saudavel';
  if (netProfit < 0) {
    marginStatus = 'prejuizo';
    warnings.push({
      code: 'NEGATIVE_MARGIN',
      severity: 'error',
      message: `Prejuízo de ${formatBRL(Math.abs(netProfit))}: o preço não cobre custos e impostos.`,
    });
  } else if (netMarginPercent < alertMargin) {
    marginStatus = 'baixa';
    warnings.push({
      code: 'LOW_MARGIN',
      severity: 'warning',
      message: `Margem líquida de ${netMarginPercent.toFixed(1)}% está abaixo do alerta configurado (${alertMargin}%).`,
    });
  }

  // 7. Referências para o painel de desconto ----------------------------
  const profitWithoutDiscount = suggestedPrice - production - suggestedPrice * (variablePercent / 100);
  const variableFraction = variablePercent / 100;
  const breakEvenPrice = variableFraction < 1 ? production / (1 - variableFraction) : Infinity;
  const alertDenominator = 1 - variableFraction - alertMargin / 100;
  const priceAtAlertMargin = alertDenominator > 0 ? production / alertDenominator : Infinity;
  const maxDiscount = (target: number) =>
    suggestedPrice > 0 && Number.isFinite(target) ? clamp((1 - target / suggestedPrice) * 100, 0, 100) : 0;

  // 8. Raio-X -----------------------------------------------------------
  const slices: Array<Omit<BreakdownSlice, 'percent'>> = [
    { key: 'material', label: 'Matéria-prima (c/ perda)', value: materialCost },
    { key: 'maquina', label: 'Hora-máquina + Setup/Acabamento', value: roundMoney(machineTotal + laborTotal) },
    { key: 'insumos', label: 'Insumos extras', value: extrasTotal },
    { key: 'impostos', label: 'Impostos & taxas', value: taxes },
    { key: 'lucro', label: 'Lucro líquido', value: netProfit },
  ];
  const breakdown: BreakdownSlice[] = slices.map((s) => ({
    ...s,
    percent: finalPrice > 0 ? (s.value / finalPrice) * 100 : 0,
  }));

  return {
    engineVersion: PRICING_ENGINE_VERSION,
    quantity,
    layers,
    machineCost,
    time: { machineMinutes, laborMinutes },
    costs: {
      material: materialCost,
      machine: machineTotal,
      labor: laborTotal,
      extras: extrasTotal,
      production,
      productionPerUnit: production / quantity,
    },
    markup: {
      mode: financial.markupMode,
      variableExpensesPercent: variablePercent,
      divisor: divisorValid ? divisorRaw : null,
      divisorValid,
      divisorAsMultiplier: divisorValid ? 1 / divisorRaw : null,
      multiplier,
      priceByDivisor: priceByDivisor !== null ? roundMoney(priceByDivisor) : null,
      priceByMultiplier: roundMoney(priceByMultiplier),
      appliedMode,
    },
    pricing: {
      suggestedPrice: roundMoney(suggestedPrice),
      discountPercent,
      discountValue: roundMoney(discountValue),
      priceAfterDiscount: roundMoney(priceAfterDiscount),
      minimumOrderValue,
      minimumApplied,
      belowMinimum,
      finalPrice,
      unitPrice,
    },
    outcome: {
      taxes,
      netProfit,
      netMarginPercent,
      effectiveMultiplier: safeDiv(finalPrice, production),
      marginStatus,
    },
    reference: {
      profitWithoutDiscount: roundMoney(profitWithoutDiscount),
      marginWithoutDiscount: suggestedPrice > 0 ? (profitWithoutDiscount / suggestedPrice) * 100 : 0,
      breakEvenPrice: Number.isFinite(breakEvenPrice) ? roundMoney(breakEvenPrice) : 0,
      maxDiscountBeforeLoss: maxDiscount(breakEvenPrice),
      maxDiscountKeepingAlertMargin: maxDiscount(priceAtAlertMargin),
    },
    breakdown,
    warnings,
    isValid: !warnings.some((w) => w.severity === 'error'),
  };
}
