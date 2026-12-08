/**
 * Estado do formulário do simulador e conversões para o payload do motor.
 * O formulário é apenas uma "casca" de UI: tudo vira `PricingInput` antes do cálculo.
 */
import type { ParsedJob } from '@/domain/integration/jobPayload';
import { defaultBasket, defaultBox, shapeLayers } from '@/domain/shapes';
import type { BasketSpec, BoxSpec, Material, Point2D, PricingInput, Quote, SystemSettings } from '@/domain/types';
import { createId } from '@/shared/lib/id';
import { maskPhone } from '@/shared/lib/masks';

export interface SimulatorLayer {
  uid: string;
  materialId: string;
  widthCm: number;
  heightCm: number;
  areaCm2?: number;
  outline?: Point2D[];
  label?: string;
}

/** Aba de dados técnicos: camadas livres, caixa ou cesta. */
export type JobMode = 'camadas' | 'caixa' | 'cesta';

export interface SimulatorForm {
  clientName: string;
  /** Telefone com máscara (XX) XXXXX-XXXX. */
  clientPhone: string;
  projectName: string;
  notes: string;
  quantity: number;
  mode: JobMode;
  layers: SimulatorLayer[];
  box: BoxSpec;
  basket: BasketSpec;
  cutMinutes: number;
  cutSeconds: number;
  finishingMinutesPerPiece: number;
  setupMinutes: number;
  extraCosts: number;
  discountPercent: number;
  applyMinimumOrder: boolean;
}

export interface SimulatorDraft {
  form: SimulatorForm;
  /** Orçamento em edição (reaberto ou já salvo). */
  editingQuoteId: string | null;
  editingCode: string | null;
  /** JSON do formulário no último salvamento (para detectar alterações). */
  savedSnapshot: string | null;
  /** Total salvo no snapshot original (para comparar após reabrir). */
  originalFinalPrice: number | null;
  originLabel: string | null;
}

export const DRAFT_STORAGE_KEY = 'sigmol:simulator-draft';

export function createLayer(materialId: string, widthCm = 10, heightCm = 10): SimulatorLayer {
  return { uid: createId(), materialId, widthCm, heightCm };
}

export function createDefaultForm(settings: SystemSettings, materials: Material[]): SimulatorForm {
  const firstMaterial = materials.find((m) => m.active) ?? materials[0];
  const firstId = firstMaterial?.id ?? '';
  return {
    clientName: '',
    clientPhone: '',
    projectName: '',
    notes: '',
    quantity: 10,
    mode: 'camadas',
    layers: [createLayer(firstId, 10, 10)],
    box: defaultBox(firstId),
    basket: defaultBasket(firstId),
    cutMinutes: 2,
    cutSeconds: 0,
    finishingMinutesPerPiece: 1,
    setupMinutes: settings.machine.defaultSetupMinutes,
    extraCosts: settings.machine.defaultExtrasPerOrder,
    discountPercent: 0,
    applyMinimumOrder: settings.financial.applyMinimumByDefault,
  };
}

export function createEmptyDraft(form: SimulatorForm): SimulatorDraft {
  return {
    form,
    editingQuoteId: null,
    editingCode: null,
    savedSnapshot: null,
    originalFinalPrice: null,
    originLabel: null,
  };
}

/**
 * Formulário → payload do motor. Em caixa/cesta as camadas são as peças geradas
 * pelas medidas, e as medidas vão junto (`shape`) para reabrir o orçamento.
 */
export function toPricingInput(form: SimulatorForm, materials: ReadonlyArray<Material> = []): PricingInput {
  const shape = form.mode === 'caixa' ? form.box : form.mode === 'cesta' ? form.basket : undefined;
  return {
    quantity: form.quantity,
    layers: shape
      ? shapeLayers(shape, materials)
      : form.layers.map(({ materialId, widthCm, heightCm, areaCm2, outline, label }) => ({
      materialId,
      widthCm,
      heightCm,
      ...(areaCm2 ? { areaCm2 } : {}),
      ...(outline ? { outline } : {}),
      ...(label ? { label } : {}),
    })),
    machineTimeSeconds: Math.max(0, form.cutMinutes) * 60 + Math.max(0, form.cutSeconds),
    finishingMinutesPerPiece: form.finishingMinutesPerPiece,
    setupMinutes: form.setupMinutes,
    extraCosts: form.extraCosts,
    discountPercent: form.discountPercent,
    applyMinimumOrder: form.applyMinimumOrder,
    ...(shape ? { shape } : {}),
  };
}

function formFromInput(
  input: PricingInput,
  meta: { clientName: string; clientPhone: string; projectName: string; notes: string },
): SimulatorForm {
  const seconds = Math.round(input.machineTimeSeconds);
  return {
    clientName: meta.clientName,
    clientPhone: maskPhone(meta.clientPhone),
    projectName: meta.projectName,
    notes: meta.notes,
    quantity: input.quantity,
    mode: input.shape?.kind ?? 'camadas',
    // Em caixa/cesta as camadas salvas são peças; a aba Camadas recomeça com uma camada simples.
    layers: input.shape
      ? [createLayer(input.shape.materialId, 10, 10)]
      : input.layers.map((l) => ({ uid: createId(), ...l })),
    box: input.shape?.kind === 'caixa' ? input.shape : defaultBox(input.layers[0]?.materialId ?? ''),
    basket: input.shape?.kind === 'cesta' ? input.shape : defaultBasket(input.layers[0]?.materialId ?? ''),
    cutMinutes: Math.floor(seconds / 60),
    cutSeconds: seconds % 60,
    finishingMinutesPerPiece: input.finishingMinutesPerPiece,
    setupMinutes: input.setupMinutes,
    extraCosts: input.extraCosts,
    discountPercent: input.discountPercent,
    applyMinimumOrder: input.applyMinimumOrder,
  };
}

export function draftFromQuote(quote: Quote): SimulatorDraft {
  const form = formFromInput(quote.input, {
    clientName: quote.client.name,
    clientPhone: quote.client.phone,
    projectName: quote.projectName,
    notes: quote.notes,
  });
  return {
    form,
    editingQuoteId: quote.id,
    editingCode: quote.code,
    savedSnapshot: serializeForm(form),
    originalFinalPrice: quote.result.pricing.finalPrice,
    originLabel: null,
  };
}

export function draftFromParsedJob(job: ParsedJob): SimulatorDraft {
  const form = formFromInput(job.input, {
    clientName: job.client.name,
    clientPhone: job.client.phone,
    projectName: job.projectName,
    notes: job.notes,
  });
  return { ...createEmptyDraft(form), originLabel: job.sourceLabel };
}

/** Serialização estável (sem os uids das camadas) para detectar alterações. */
export function serializeForm(form: SimulatorForm): string {
  return JSON.stringify({ ...form, layers: form.layers.map(({ uid: _uid, ...rest }) => rest) });
}

/**
 * Ajusta um rascunho antigo à versão atual: completa os campos novos (aba, caixa,
 * cesta) e troca ids de compras específicas pelos ids dos modelos de material.
 * Se o rascunho não tinha alterações pendentes, continua "sem alterações".
 */
export function normalizeDraft(draft: SimulatorDraft, mapId: (id: string) => string, fallbackId: string): SimulatorDraft {
  const old = draft.form as SimulatorForm & Partial<Pick<SimulatorForm, 'mode' | 'box' | 'basket'>>;
  const box = { ...defaultBox(fallbackId), ...(old.box ?? {}) };
  const basket = { ...defaultBasket(fallbackId), ...(old.basket ?? {}) };
  const form: SimulatorForm = {
    ...old,
    mode: old.mode ?? 'camadas',
    layers: old.layers.map((l) => ({ ...l, materialId: mapId(l.materialId) })),
    box: { ...box, materialId: mapId(box.materialId), lidMaterialId: box.lidMaterialId ? mapId(box.lidMaterialId) : '' },
    basket: { ...basket, materialId: mapId(basket.materialId) },
  };
  if (serializeForm(form) === serializeForm(old)) return draft;
  const wasClean = draft.savedSnapshot !== null && draft.savedSnapshot === serializeForm(old);
  return { ...draft, form, savedSnapshot: wasClean ? serializeForm(form) : draft.savedSnapshot };
}
