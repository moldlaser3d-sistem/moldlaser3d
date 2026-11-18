/**
 * SIGMOL — Contrato de integração com o software de desenho/controle (estilo LightBurn).
 *
 * O futuro software proprietário exportará um JSON neste formato (`sigmol.job/v1`).
 * Este adaptador valida o payload, converte unidades (mm → cm), resolve os materiais
 * cadastrados e devolve um `PricingInput` pronto para o `calculatePricing()`.
 *
 * Fluxo: Software de desenho → JSON → parseJobPayload() → calculatePricing() → Quote
 */

import type { MaterialPricingData, MaterialType, Point2D, PricingInput, PricingLayer } from '../types';

export const JOB_PAYLOAD_SCHEMA = 'sigmol.job/v1';

export type LengthUnit = 'mm' | 'cm';

export interface ExternalJobLayer {
  /** ID do material no SIGMOL (preferencial). */
  materialId?: string;
  /** Alternativa: descrição do material para casar com o cadastro. */
  material?: { name?: string; type?: MaterialType; thicknessMm?: number };
  /** Bounding box da camada, na unidade do payload. */
  width: number;
  height: number;
  /** Área real ocupada (unidade²), se o software calcular o nesting. */
  area?: number;
  /** Contorno da peça (unidade do payload) para a pré-visualização 3D. */
  outline?: Point2D[];
  label?: string;
}

export interface ExternalJobPayload {
  schema: typeof JOB_PAYLOAD_SCHEMA;
  units?: LengthUnit;
  source?: { app?: string; version?: string; file?: string; exportedAt?: string };
  client?: { name?: string; phone?: string };
  project?: { name?: string; quantity?: number; notes?: string };
  job: {
    /** Tempo de máquina POR PEÇA em segundos... */
    machineTimeSeconds?: number;
    /** ...ou como o LightBurn exibe: "HH:MM:SS" / "MM:SS". */
    machineTime?: string;
    finishingMinutesPerPiece?: number;
    setupMinutes?: number;
    extraCosts?: number;
    layers: ExternalJobLayer[];
  };
  commercial?: { discountPercent?: number; applyMinimumOrder?: boolean };
}

export interface ParsedJob {
  input: PricingInput;
  client: { name: string; phone: string };
  projectName: string;
  notes: string;
  sourceLabel: string;
  warnings: string[];
}

export type ParseJobResult = { ok: true; job: ParsedJob } | { ok: false; errors: string[] };

export interface ParseJobDefaults {
  setupMinutes: number;
  extraCosts: number;
  applyMinimumOrder: boolean;
}

/** "HH:MM:SS", "MM:SS" ou "SS" → segundos. */
export function parseDuration(value: string): number | null {
  const parts = value.trim().split(':').map((p) => Number(p.replace(',', '.')));
  if (parts.length === 0 || parts.length > 3 || parts.some((p) => !Number.isFinite(p) || p < 0)) return null;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPositive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const optNumber = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

function resolveMaterial(
  layer: ExternalJobLayer,
  materials: ReadonlyArray<MaterialPricingData>,
): MaterialPricingData | undefined {
  if (layer.materialId) {
    const byId = materials.find((m) => m.id === layer.materialId);
    if (byId) return byId;
  }
  const spec = layer.material;
  if (!spec) return undefined;
  const candidates = materials.filter(
    (m) =>
      (!spec.type || m.type === spec.type) &&
      (spec.thicknessMm === undefined || Math.abs(m.thicknessMm - spec.thicknessMm) < 0.01),
  );
  if (spec.name) {
    const needle = spec.name.toLowerCase();
    const byName = candidates.find((m) => m.name.toLowerCase().includes(needle) || needle.includes(m.name.toLowerCase()));
    if (byName) return byName;
  }
  return candidates[0];
}

/** Valida e converte o JSON externo em `PricingInput`. */
export function parseJobPayload(
  raw: unknown,
  materials: ReadonlyArray<MaterialPricingData>,
  defaults: ParseJobDefaults,
): ParseJobResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return { ok: false, errors: ['JSON inválido: verifique vírgulas, aspas e chaves.'] };
    }
  }
  if (!isObject(data)) return { ok: false, errors: ['O payload deve ser um objeto JSON.'] };
  if (data.schema !== JOB_PAYLOAD_SCHEMA) {
    errors.push(`Campo "schema" deve ser "${JOB_PAYLOAD_SCHEMA}".`);
  }
  if (!isObject(data.job)) {
    return { ok: false, errors: [...errors, 'Campo "job" ausente.'] };
  }
  const payload = data as unknown as ExternalJobPayload;
  const units: LengthUnit = payload.units === 'mm' ? 'mm' : 'cm';
  const toCm = (v: number) => (units === 'mm' ? v / 10 : v);

  // Tempo de máquina
  let machineTimeSeconds = optNumber(payload.job.machineTimeSeconds);
  if (machineTimeSeconds === undefined && typeof payload.job.machineTime === 'string') {
    machineTimeSeconds = parseDuration(payload.job.machineTime) ?? undefined;
    if (machineTimeSeconds === undefined) errors.push('job.machineTime deve estar no formato "HH:MM:SS" ou "MM:SS".');
  }
  if (machineTimeSeconds === undefined) {
    warnings.push('Tempo de máquina não informado: considerado 0.');
    machineTimeSeconds = 0;
  }

  // Camadas
  if (!Array.isArray(payload.job.layers) || payload.job.layers.length === 0) {
    errors.push('job.layers deve conter ao menos uma camada.');
  }
  const layers: PricingLayer[] = [];
  (Array.isArray(payload.job.layers) ? payload.job.layers : []).forEach((layer, i) => {
    if (!isObject(layer)) {
      errors.push(`Camada ${i + 1}: formato inválido.`);
      return;
    }
    if (!isPositive(layer.width) || !isPositive(layer.height)) {
      errors.push(`Camada ${i + 1}: "width" e "height" devem ser números positivos.`);
      return;
    }
    const material = resolveMaterial(layer, materials);
    if (!material) {
      errors.push(
        `Camada ${i + 1}: material não encontrado no cadastro (${layer.materialId ?? layer.material?.name ?? 'sem identificação'}).`,
      );
      return;
    }
    if (!layer.materialId || layer.materialId !== material.id) {
      warnings.push(`Camada ${i + 1}: material associado a "${material.name}".`);
    }
    layers.push({
      materialId: material.id,
      widthCm: toCm(layer.width),
      heightCm: toCm(layer.height),
      areaCm2: isPositive(layer.area) ? (units === 'mm' ? layer.area / 100 : layer.area) : undefined,
      outline: Array.isArray(layer.outline)
        ? layer.outline
            .filter((p): p is Point2D => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n)))
            .map(([x, y]) => [toCm(x), toCm(y)] as Point2D)
        : undefined,
      label: typeof layer.label === 'string' ? layer.label : undefined,
    });
  });

  const quantity = optNumber(payload.project?.quantity);
  if (quantity !== undefined && (quantity < 1 || !Number.isInteger(quantity))) {
    errors.push('project.quantity deve ser um inteiro maior ou igual a 1.');
  }

  if (errors.length > 0) return { ok: false, errors };

  const sourceLabel = [payload.source?.app, payload.source?.version].filter(Boolean).join(' ') || 'JSON externo';

  return {
    ok: true,
    job: {
      input: {
        quantity: quantity ?? 1,
        layers,
        machineTimeSeconds,
        finishingMinutesPerPiece: Math.max(0, optNumber(payload.job.finishingMinutesPerPiece) ?? 0),
        setupMinutes: Math.max(0, optNumber(payload.job.setupMinutes) ?? defaults.setupMinutes),
        extraCosts: Math.max(0, optNumber(payload.job.extraCosts) ?? defaults.extraCosts),
        discountPercent: Math.max(0, optNumber(payload.commercial?.discountPercent) ?? 0),
        applyMinimumOrder:
          typeof payload.commercial?.applyMinimumOrder === 'boolean'
            ? payload.commercial.applyMinimumOrder
            : defaults.applyMinimumOrder,
      },
      client: {
        name: payload.client?.name ?? '',
        phone: (payload.client?.phone ?? '').replace(/\D/g, ''),
      },
      projectName: payload.project?.name ?? payload.source?.file ?? '',
      notes: payload.project?.notes ?? '',
      sourceLabel,
      warnings,
    },
  };
}

/** Exporta o estado atual do simulador no mesmo contrato (ida e volta). */
export function toJobPayload(params: {
  input: PricingInput;
  client: { name: string; phone: string };
  projectName: string;
  notes?: string;
}): ExternalJobPayload {
  const { input } = params;
  return {
    schema: JOB_PAYLOAD_SCHEMA,
    units: 'cm',
    source: { app: 'SIGMOL Simulador', version: '1.0', exportedAt: new Date().toISOString() },
    client: { name: params.client.name, phone: params.client.phone },
    project: { name: params.projectName, quantity: input.quantity, notes: params.notes },
    job: {
      machineTimeSeconds: input.machineTimeSeconds,
      finishingMinutesPerPiece: input.finishingMinutesPerPiece,
      setupMinutes: input.setupMinutes,
      extraCosts: input.extraCosts,
      layers: input.layers.map((l) => ({
        materialId: l.materialId,
        width: l.widthCm,
        height: l.heightCm,
        area: l.areaCm2,
        outline: l.outline,
        label: l.label,
      })),
    },
    commercial: { discountPercent: input.discountPercent, applyMinimumOrder: input.applyMinimumOrder },
  };
}

/** Exemplo de payload, como o futuro software de desenho enviaria (unidades em mm, como no LightBurn). */
export const SAMPLE_JOB_PAYLOAD: ExternalJobPayload = {
  schema: JOB_PAYLOAD_SCHEMA,
  units: 'mm',
  source: { app: 'Moldlaser CAM', version: '0.1-preview', file: 'topo-de-bolo-ana-15anos.lbrn2' },
  client: { name: 'Ana Paula Ribeiro', phone: '(21) 98877-6655' },
  project: { name: 'Topo de Bolo 15 Anos — Ana', quantity: 3, notes: 'Acabamento espelhado dourado na frente.' },
  job: {
    machineTime: '00:06:40',
    finishingMinutesPerPiece: 8,
    setupMinutes: 12,
    extraCosts: 9.5,
    layers: [
      {
        material: { type: 'mdf', thicknessMm: 3 },
        width: 180,
        height: 120,
        label: 'Base de sustentação',
      },
      {
        material: { name: 'Cristal', type: 'acrilico', thicknessMm: 3 },
        width: 170,
        height: 110,
        area: 14200,
        label: 'Nome em acrílico',
        outline: [
          [0, 0],
          [170, 0],
          [170, 70],
          [130, 110],
          [40, 110],
          [0, 70],
        ],
      },
    ],
  },
  commercial: { discountPercent: 0, applyMinimumOrder: true },
};
