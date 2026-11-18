/**
 * Serviço de orçamentos: orquestra motor de cálculo + repositório.
 * Mantém a regra "todo orçamento salvo carrega um snapshot imutável" de custos,
 * configurações e materiais, para que o histórico não mude quando os preços mudarem.
 */
import type {
  Material,
  MaterialPricingData,
  PricingInput,
  PricingResult,
  Quote,
  QuoteSource,
  QuoteStatus,
  SystemSettings,
} from '@/domain/types';
import { repositories } from '@/services/database';

export interface SaveQuoteParams {
  /** Se informado, atualiza o orçamento existente. */
  id?: string | null;
  client: { name: string; phone: string };
  projectName: string;
  notes: string;
  input: PricingInput;
  result: PricingResult;
  settings: SystemSettings;
  materials: Material[];
  source?: QuoteSource;
}

function toPricingData(materials: Material[], input: PricingInput): MaterialPricingData[] {
  const used = new Set(input.layers.map((l) => l.materialId));
  return materials
    .filter((m) => used.has(m.id))
    .map(({ id, name, type, thicknessMm, sheetWidthCm, sheetHeightCm, sheetPrice }) => ({
      id,
      name,
      type,
      thicknessMm,
      sheetWidthCm,
      sheetHeightCm,
      sheetPrice,
    }));
}

export async function saveQuote(params: SaveQuoteParams): Promise<Quote> {
  const payload = {
    client: { name: params.client.name.trim(), phone: params.client.phone.replace(/\D/g, '') },
    projectName: params.projectName.trim(),
    notes: params.notes.trim(),
    input: params.input,
    result: params.result,
    settingsSnapshot: { machine: params.settings.machine, financial: params.settings.financial },
    materialsSnapshot: toPricingData(params.materials, params.input),
  };

  if (params.id) {
    return repositories.quotes.update(params.id, payload);
  }
  return repositories.quotes.create({
    ...payload,
    status: 'pendente',
    source: params.source ?? 'simulador',
  });
}

export async function duplicateQuote(id: string): Promise<Quote> {
  const original = await repositories.quotes.getById(id);
  if (!original) throw new Error('Orçamento não encontrado.');
  const { client, projectName, notes, input, result, settingsSnapshot, materialsSnapshot } = original;
  return repositories.quotes.create({
    client,
    projectName: `${projectName} (cópia)`,
    notes,
    input,
    result,
    settingsSnapshot,
    materialsSnapshot,
    status: 'pendente',
    source: 'duplicado',
  });
}

export function changeQuoteStatus(id: string, status: QuoteStatus, note?: string): Promise<Quote> {
  return repositories.quotes.changeStatus(id, status, note);
}

export function deleteQuote(id: string): Promise<void> {
  return repositories.quotes.remove(id);
}
