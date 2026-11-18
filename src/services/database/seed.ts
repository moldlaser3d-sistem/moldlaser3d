import type { Transaction } from 'dexie';
import { DEFAULT_FINANCIAL_SETTINGS, DEFAULT_MACHINE_SETTINGS } from '@/domain/defaults';
import { calculatePricing } from '@/domain/pricingEngine';
import { formatQuoteCode } from '@/domain/quoteStatus';
import type { Material, PricingInput, Quote, QuoteStatus, SystemSettings } from '@/domain/types';

const daysAgo = (days: number, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

const seedTimestamp = daysAgo(14, 9);

export const SEED_MATERIALS: Material[] = [
  {
    id: 'mat-acrilico-cristal-3mm',
    name: 'Acrílico Cristal 3mm',
    type: 'acrilico',
    thicknessMm: 3,
    sheetWidthCm: 100,
    sheetHeightCm: 60,
    sheetPrice: 129.9,
    color: '#BFE9F5',
    finish: 'transparente',
    active: true,
    createdAt: seedTimestamp,
    updatedAt: seedTimestamp,
  },
  {
    id: 'mat-acrilico-preto-3mm',
    name: 'Acrílico Preto 3mm',
    type: 'acrilico',
    thicknessMm: 3,
    sheetWidthCm: 100,
    sheetHeightCm: 60,
    sheetPrice: 139.9,
    color: '#111827',
    finish: 'solido',
    active: true,
    createdAt: seedTimestamp,
    updatedAt: seedTimestamp,
  },
  {
    id: 'mat-mdf-cru-3mm',
    name: 'MDF Cru 3mm',
    type: 'mdf',
    thicknessMm: 3,
    sheetWidthCm: 90,
    sheetHeightCm: 60,
    sheetPrice: 12.9,
    color: '#B9875A',
    finish: 'madeira',
    active: true,
    createdAt: seedTimestamp,
    updatedAt: seedTimestamp,
  },
  {
    id: 'mat-mdf-branco-6mm',
    name: 'MDF Branco 6mm',
    type: 'mdf',
    thicknessMm: 6,
    sheetWidthCm: 90,
    sheetHeightCm: 60,
    sheetPrice: 29.9,
    color: '#F1F5F9',
    finish: 'solido',
    active: true,
    createdAt: seedTimestamp,
    updatedAt: seedTimestamp,
  },
];

export const SEED_SETTINGS: SystemSettings = {
  id: 'default',
  machine: DEFAULT_MACHINE_SETTINGS,
  financial: DEFAULT_FINANCIAL_SETTINGS,
  updatedAt: seedTimestamp,
};

interface SeedQuoteSpec {
  sequence: number;
  status: QuoteStatus;
  createdAt: string;
  client: { name: string; phone: string };
  projectName: string;
  notes: string;
  input: PricingInput;
  history: Array<{ status: QuoteStatus; at: string }>;
}

const SEED_QUOTE_SPECS: SeedQuoteSpec[] = [
  {
    sequence: 1,
    status: 'aprovado',
    createdAt: daysAgo(6, 14),
    client: { name: 'Mariana Alves', phone: '11987654321' },
    projectName: 'Chaveiros Personalizados — Formatura 3ºB',
    notes: 'Gravação do nome de cada aluno no verso. Argolas inclusas.',
    input: {
      quantity: 40,
      layers: [{ materialId: 'mat-acrilico-cristal-3mm', widthCm: 5, heightCm: 4, label: 'Chaveiro' }],
      machineTimeSeconds: 45,
      finishingMinutesPerPiece: 0.5,
      setupMinutes: 15,
      extraCosts: 12,
      discountPercent: 0,
      applyMinimumOrder: true,
    },
    history: [
      { status: 'pendente', at: daysAgo(6, 14) },
      { status: 'aprovado', at: daysAgo(5, 11) },
    ],
  },
  {
    sequence: 2,
    status: 'pendente',
    createdAt: daysAgo(1, 16),
    client: { name: 'Café Grão Nobre', phone: '31991234567' },
    projectName: 'Placa Decorativa em Camadas — Logo',
    notes: 'Fixação com fita dupla-face VHB. Cliente pediu prazo de 5 dias úteis.',
    input: {
      quantity: 2,
      layers: [
        { materialId: 'mat-mdf-branco-6mm', widthCm: 30, heightCm: 20, label: 'Base' },
        { materialId: 'mat-acrilico-cristal-3mm', widthCm: 28, heightCm: 18, label: 'Moldura cristal' },
        { materialId: 'mat-acrilico-preto-3mm', widthCm: 20, heightCm: 10, label: 'Logo' },
      ],
      machineTimeSeconds: 12 * 60 + 30,
      finishingMinutesPerPiece: 20,
      setupMinutes: 25,
      extraCosts: 15,
      discountPercent: 5,
      applyMinimumOrder: true,
    },
    history: [{ status: 'pendente', at: daysAgo(1, 16) }],
  },
];

export function buildSeedQuotes(): Quote[] {
  const context = {
    materials: SEED_MATERIALS,
    machine: SEED_SETTINGS.machine,
    financial: SEED_SETTINGS.financial,
  };
  return SEED_QUOTE_SPECS.map((spec) => {
    const usedIds = new Set(spec.input.layers.map((l) => l.materialId));
    return {
      id: `seed-quote-${spec.sequence}`,
      sequence: spec.sequence,
      code: formatQuoteCode(spec.sequence),
      status: spec.status,
      statusHistory: spec.history,
      client: spec.client,
      projectName: spec.projectName,
      notes: spec.notes,
      input: spec.input,
      result: calculatePricing(spec.input, context),
      settingsSnapshot: { machine: SEED_SETTINGS.machine, financial: SEED_SETTINGS.financial },
      materialsSnapshot: SEED_MATERIALS.filter((m) => usedIds.has(m.id)).map(
        ({ id, name, type, thicknessMm, sheetWidthCm, sheetHeightCm, sheetPrice }) => ({
          id,
          name,
          type,
          thicknessMm,
          sheetWidthCm,
          sheetHeightCm,
          sheetPrice,
        }),
      ),
      source: 'seed',
      createdAt: spec.createdAt,
      updatedAt: spec.history[spec.history.length - 1].at,
    };
  });
}

/** Executado pelo Dexie apenas quando o banco é criado pela primeira vez. */
export function populateSeed(tx: Transaction): void {
  const quotes = buildSeedQuotes();
  tx.table('materials').bulkAdd(SEED_MATERIALS);
  tx.table('settings').add(SEED_SETTINGS);
  tx.table('quotes').bulkAdd(quotes);
  tx.table('meta').add({ key: 'quoteSequence', value: quotes.length });
}
