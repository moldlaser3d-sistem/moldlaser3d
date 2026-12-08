import type { FinancialSettings, MachineSettings, MaterialFinish, MaterialType } from './types';

/** Parâmetros padrão de máquina e operação (laser CO₂ de bancada, uso MEI). */
export const DEFAULT_MACHINE_SETTINGS: MachineSettings = {
  machineValue: 18000,
  machineLifeHours: 10000,
  tubeCost: 1400,
  tubeLifeHours: 2000,
  opticsCost: 300,
  opticsLifeHours: 600,
  maintenanceMonthly: 120,
  monthlyOperatingHours: 80,
  powerKw: 1.5,
  energyTariffKwh: 0.95,
  costPerMinuteOverride: null,
  wasteFactorPercent: 15,
  laborHourlyRate: 35,
  defaultSetupMinutes: 15,
  defaultExtrasPerOrder: 0,
};

/** Regras financeiras padrão. */
export const DEFAULT_FINANCIAL_SETTINGS: FinancialSettings = {
  markupMode: 'divisor',
  markupMultiplier: 2.5,
  desiredMarginPercent: 30,
  dasPercent: 1.45,
  dasMonthlyValue: 87.05,
  averageMonthlyRevenue: 6000,
  paymentFeePercent: 3.5,
  otherVariablePercent: 0,
  minimumOrderValue: 30,
  applyMinimumByDefault: true,
  lowMarginAlertPercent: 15,
  quoteValidityDays: 7,
};

export const MATERIAL_TYPE_LABEL: Record<MaterialType, string> = {
  acrilico: 'Acrílico',
  mdf: 'MDF',
  outros: 'Outros',
  filamento: 'Filamento 3D',
};

/** Materiais cortados no laser (chapas). Filamento fica fora do simulador de corte. */
export const isSheetMaterial = (m: { type: MaterialType }): boolean => m.type !== 'filamento';

export const MATERIAL_FINISH_LABEL: Record<MaterialFinish, string> = {
  transparente: 'Translúcido',
  solido: 'Sólido / Opaco',
  espelhado: 'Espelhado',
  madeira: 'Madeira',
};

/** Aparência sugerida ao trocar o tipo de material no cadastro. */
export const DEFAULT_APPEARANCE_BY_TYPE: Record<MaterialType, { color: string; finish: MaterialFinish }> = {
  acrilico: { color: '#BFE9F5', finish: 'transparente' },
  mdf: { color: '#B9875A', finish: 'madeira' },
  outros: { color: '#94A3B8', finish: 'solido' },
  filamento: { color: '#FFFFFF', finish: 'solido' },
};

/** Cor nomeada da paleta do cadastro de materiais. */
export interface NamedColor {
  name: string;
  hex: string;
  /** Acabamento sugerido ao escolher a cor (ex.: dourado → espelhado). */
  finish?: MaterialFinish;
}

/** Paleta de cores oferecida no cadastro (acrílico, MDF e filamento). */
export const COLOR_PALETTE: NamedColor[] = [
  { name: 'Cristal', hex: '#BFE9F5', finish: 'transparente' },
  { name: 'Branco', hex: '#FFFFFF', finish: 'solido' },
  { name: 'Branco leitoso', hex: '#F1F5F9', finish: 'solido' },
  { name: 'Preto', hex: '#111827', finish: 'solido' },
  { name: 'Fumê', hex: '#4B5563', finish: 'transparente' },
  { name: 'Cinza', hex: '#9CA3AF', finish: 'solido' },
  { name: 'Dourado espelhado', hex: '#D4AF37', finish: 'espelhado' },
  { name: 'Prata espelhado', hex: '#C0C0C0', finish: 'espelhado' },
  { name: 'Rosé gold espelhado', hex: '#E8B4A0', finish: 'espelhado' },
  { name: 'Cobre espelhado', hex: '#B87333', finish: 'espelhado' },
  { name: 'Dourado fosco', hex: '#C9A227', finish: 'solido' },
  { name: 'Vermelho', hex: '#DC2626', finish: 'solido' },
  { name: 'Vinho', hex: '#7F1D1D', finish: 'solido' },
  { name: 'Pink', hex: '#E60067', finish: 'solido' },
  { name: 'Rosa', hex: '#F472B6', finish: 'solido' },
  { name: 'Rosa bebê', hex: '#F9C6D9', finish: 'solido' },
  { name: 'Laranja', hex: '#F77F00', finish: 'solido' },
  { name: 'Amarelo', hex: '#FACC15', finish: 'solido' },
  { name: 'Verde', hex: '#22C55E', finish: 'solido' },
  { name: 'Verde bandeira', hex: '#15803D', finish: 'solido' },
  { name: 'Verde menta', hex: '#A7F3D0', finish: 'solido' },
  { name: 'Azul', hex: '#2563EB', finish: 'solido' },
  { name: 'Azul marinho', hex: '#1E3A8A', finish: 'solido' },
  { name: 'Azul bebê', hex: '#BFDBFE', finish: 'solido' },
  { name: 'Azul turquesa', hex: '#06B6D4', finish: 'solido' },
  { name: 'Roxo', hex: '#7C3AED', finish: 'solido' },
  { name: 'Lilás', hex: '#C4B5FD', finish: 'solido' },
  { name: 'Marrom', hex: '#78350F', finish: 'solido' },
  { name: 'Bege', hex: '#E7D7B9', finish: 'solido' },
  { name: 'Nude', hex: '#E9C9A9', finish: 'solido' },
  { name: 'Cru', hex: '#B9875A', finish: 'madeira' },
  { name: 'Madeira clara', hex: '#D8B98C', finish: 'madeira' },
  { name: 'Madeira escura', hex: '#6B4226', finish: 'madeira' },
  { name: 'Natural', hex: '#F3EFE0', finish: 'solido' },
];

/** Nome da cor na paleta para um hex, ou vazio se não estiver na paleta. */
export function colorNameForHex(hex: string): string {
  const upper = hex.toUpperCase();
  return COLOR_PALETTE.find((c) => c.hex === upper)?.name ?? '';
}
