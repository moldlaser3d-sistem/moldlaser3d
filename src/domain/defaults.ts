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
};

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
};
