/**
 * Estado do formulário do simulador e conversões para o payload do motor.
 * O formulário é apenas uma "casca" de UI: tudo vira `PricingInput` antes do cálculo.
 */
import type { ParsedJob } from '@/domain/integration/jobPayload';
import type { Material, Point2D, PricingInput, Quote, SystemSettings } from '@/domain/types';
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

export interface SimulatorForm {
  clientName: string;
  /** Telefone com máscara (XX) XXXXX-XXXX. */
  clientPhone: string;
  projectName: string;
  notes: string;
  quantity: number;
  layers: SimulatorLayer[];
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
  return {
    clientName: '',
    clientPhone: '',
    projectName: '',
    notes: '',
    quantity: 10,
    layers: [createLayer(firstMaterial?.id ?? '', 10, 10)],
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

export function toPricingInput(form: SimulatorForm): PricingInput {
  return {
    quantity: form.quantity,
    layers: form.layers.map(({ materialId, widthCm, heightCm, areaCm2, outline, label }) => ({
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
    layers: input.layers.map((l) => ({ uid: createId(), ...l })),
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
