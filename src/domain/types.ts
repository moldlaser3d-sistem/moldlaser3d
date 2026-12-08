/**
 * SIGMOL — Tipos de domínio.
 *
 * Este arquivo NÃO depende de React, banco de dados ou qualquer detalhe de infraestrutura.
 * Tudo aqui é serializável em JSON, para que os mesmos contratos possam trafegar
 * por uma API REST/GraphQL ou vir do futuro software de desenho (estilo LightBurn).
 */

/* ------------------------------------------------------------------ */
/* Matéria-prima                                                       */
/* ------------------------------------------------------------------ */

/** `filamento` = rolo de filamento para impressora 3D, calculado por peso (não por área). */
export type MaterialType = 'acrilico' | 'mdf' | 'outros' | 'filamento';

/** Acabamento visual usado pela pré-visualização 3D. */
export type MaterialFinish = 'transparente' | 'solido' | 'espelhado' | 'madeira';

export interface Material {
  id: string;
  name: string;
  type: MaterialType;
  thicknessMm: number;
  sheetWidthCm: number;
  sheetHeightCm: number;
  /** Preço pago na chapa inteira (R$) — no rolo inteiro, para filamento. Valor de UMA unidade. */
  sheetPrice: number;
  /** Quantidade em estoque deste mesmo modelo (chapas ou rolos). */
  quantity: number;
  /** Peso do rolo de filamento em gramas (0 para chapas). */
  weightG: number;
  /** Cor aproximada (hex) usada na pré-visualização 3D. */
  color: string;
  /** Nome da cor (ex.: "Dourado espelhado"), usado no custo médio por cor. */
  colorName: string;
  finish: MaterialFinish;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Subconjunto mínimo de um material que o motor de cálculo precisa. */
export type MaterialPricingData = Pick<
  Material,
  'id' | 'name' | 'type' | 'thicknessMm' | 'sheetWidthCm' | 'sheetHeightCm' | 'sheetPrice'
>;

/* ------------------------------------------------------------------ */
/* Configurações (Operacional + Financeiro)                            */
/* ------------------------------------------------------------------ */

export interface MachineSettings {
  /** Valor de compra da máquina (R$) e vida útil estimada (h) → depreciação. */
  machineValue: number;
  machineLifeHours: number;
  /** Tubo laser CO₂: preço de reposição (R$) e vida útil (h). */
  tubeCost: number;
  tubeLifeHours: number;
  /** Lentes + espelhos: custo do kit (R$) e vida útil (h). */
  opticsCost: number;
  opticsLifeHours: number;
  /** Manutenção preventiva mensal (R$) dividida pelas horas de operação no mês. */
  maintenanceMonthly: number;
  monthlyOperatingHours: number;
  /** Potência total em operação (laser + chiller + exaustor), em kW, e tarifa R$/kWh. */
  powerKw: number;
  energyTariffKwh: number;
  /** Se informado, substitui o custo/minuto calculado pelos componentes. */
  costPerMinuteOverride: number | null;

  /** Fator de perda / aproveitamento (nesting + kerf), em %. */
  wasteFactorPercent: number;
  /** Valor da hora de mão de obra (setup + acabamento), em R$/h. */
  laborHourlyRate: number;
  /** Tempo padrão de setup por pedido (preparo do arquivo, posicionamento), em minutos. */
  defaultSetupMinutes: number;
  /** Insumos extras padrão por pedido (R$). */
  defaultExtrasPerOrder: number;
}

export type MarkupMode = 'divisor' | 'multiplicador';

export interface FinancialSettings {
  markupMode: MarkupMode;
  /** Markup multiplicador (ex.: 2.5×). */
  markupMultiplier: number;
  /** Margem de lucro líquida desejada (%), usada no markup divisor. */
  desiredMarginPercent: number;
  /** DAS MEI proporcional (% sobre o faturamento). */
  dasPercent: number;
  /** Auxiliares para calcular o DAS proporcional. */
  dasMonthlyValue: number;
  averageMonthlyRevenue: number;
  /** Taxa de maquininha / PIX / gateway (%). */
  paymentFeePercent: number;
  /** Outras despesas variáveis (comissões, marketplace...) (%). */
  otherVariablePercent: number;
  /** Pedido mínimo (R$). */
  minimumOrderValue: number;
  applyMinimumByDefault: boolean;
  /** Abaixo desta margem líquida (%) o simulador alerta em laranja. */
  lowMarginAlertPercent: number;
  /** Validade padrão da proposta (dias). */
  quoteValidityDays: number;
}

export interface SystemSettings {
  id: 'default';
  machine: MachineSettings;
  financial: FinancialSettings;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Motor de precificação — entrada                                     */
/* ------------------------------------------------------------------ */

/** Ponto 2D em centímetros (contorno vindo do software de desenho). */
export type Point2D = [number, number];

export interface PricingLayer {
  materialId: string;
  /** Dimensões da área ocupada pela peça nesta camada (bounding box), em cm. */
  widthCm: number;
  heightCm: number;
  /**
   * Área real ocupada (cm²). Quando o software de desenho calcula o nesting,
   * ele pode enviar a área exata; caso contrário usa-se largura × altura.
   */
  areaCm2?: number;
  /** Contorno opcional (cm) para a pré-visualização 3D. */
  outline?: Point2D[];
  label?: string;
}

/** Caixa (aberta em cima) com tampa opcional que encaixa por fora. Medidas externas em cm. */
export interface BoxSpec {
  kind: 'caixa';
  materialId: string;
  widthCm: number;
  heightCm: number;
  depthCm: number;
  withLid: boolean;
  /** Material da tampa; vazio = o mesmo da caixa. */
  lidMaterialId: string;
  /** Calcula a medida da tampa a partir da caixa (+ espessura + folga). */
  lidAuto: boolean;
  lidWidthCm: number;
  lidDepthCm: number;
  /** Altura da aba da tampa (0 = tampa reta, sem aba). */
  lidRimCm: number;
  /** Folga de encaixe por lado (mm). */
  lidClearanceMm: number;
}

/** Cesta aberta com alça central opcional. Medidas externas em cm. */
export interface BasketSpec {
  kind: 'cesta';
  materialId: string;
  widthCm: number;
  heightCm: number;
  depthCm: number;
  withHandle: boolean;
  /** Quanto a alça sobe acima da borda da cesta (cm). */
  handleHeightCm: number;
}

/** Peça montada a partir de medidas (as camadas viram a lista de peças para corte). */
export type ShapeSpec = BoxSpec | BasketSpec;

/**
 * Payload estruturado do motor de cálculo.
 * No futuro virá diretamente do software de desenho/controle (estilo LightBurn).
 */
export interface PricingInput {
  /** Quantidade de peças do lote. */
  quantity: number;
  /** Camadas/materiais que compõem UMA peça. */
  layers: PricingLayer[];
  /** Tempo de corte/gravação POR PEÇA informado pelo LightBurn (segundos). */
  machineTimeSeconds: number;
  /** Acabamento/montagem manual POR PEÇA (minutos). */
  finishingMinutesPerPiece: number;
  /** Setup do pedido: preparo de arquivo, posicionamento, limpeza da mesa (minutos). */
  setupMinutes: number;
  /** Insumos extras do pedido (cola, fita, embalagem, ferragens...) em R$. */
  extraCosts: number;
  /** Desconto manual (%) sobre o preço sugerido. */
  discountPercent: number;
  /** Se verdadeiro, aplica automaticamente o pedido mínimo. */
  applyMinimumOrder: boolean;
  /** Quando o job é uma caixa/cesta: as medidas que geraram as camadas (peças). */
  shape?: ShapeSpec;
}

export interface PricingContext {
  materials: ReadonlyArray<MaterialPricingData>;
  machine: MachineSettings;
  financial: FinancialSettings;
}

/* ------------------------------------------------------------------ */
/* Motor de precificação — saída                                       */
/* ------------------------------------------------------------------ */

export interface MachineCostBreakdown {
  perHour: {
    depreciacao: number;
    tubo: number;
    oticas: number;
    manutencao: number;
    energia: number;
  };
  calculatedPerHour: number;
  calculatedPerMinute: number;
  /** Valor efetivamente usado (override ou calculado). */
  effectivePerMinute: number;
  isOverridden: boolean;
}

export interface LayerCostBreakdown {
  index: number;
  materialId: string;
  materialName: string;
  thicknessMm: number;
  areaPerPieceCm2: number;
  areaWithWastePerPieceCm2: number;
  costPerCm2: number;
  costPerPiece: number;
  totalCost: number;
  /** Estimativa de chapas consumidas no lote (com perda). */
  sheetsEstimate: number;
  missingMaterial: boolean;
}

export type MarginStatus = 'saudavel' | 'baixa' | 'prejuizo';

export type BreakdownKey = 'material' | 'maquina' | 'insumos' | 'impostos' | 'lucro';

export interface BreakdownSlice {
  key: BreakdownKey;
  label: string;
  value: number;
  /** Percentual sobre o preço final. */
  percent: number;
}

export type WarningSeverity = 'info' | 'warning' | 'error';

export interface PricingWarning {
  code:
    | 'INVALID_QUANTITY'
    | 'NO_LAYERS'
    | 'MATERIAL_NOT_FOUND'
    | 'INVALID_DIMENSIONS'
    | 'LAYER_LARGER_THAN_SHEET'
    | 'INVALID_DIVISOR'
    | 'MINIMUM_ORDER_APPLIED'
    | 'BELOW_MINIMUM_ORDER'
    | 'LOW_MARGIN'
    | 'NEGATIVE_MARGIN'
    | 'ZERO_MACHINE_TIME';
  severity: WarningSeverity;
  message: string;
}

export interface PricingResult {
  engineVersion: string;
  quantity: number;
  layers: LayerCostBreakdown[];
  machineCost: MachineCostBreakdown;
  time: {
    machineMinutes: number;
    laborMinutes: number;
  };
  costs: {
    material: number;
    machine: number;
    labor: number;
    extras: number;
    /** Custo total de produção do lote. */
    production: number;
    productionPerUnit: number;
  };
  markup: {
    mode: MarkupMode;
    /** Despesas variáveis totais (%) = DAS + maquininha + outras. */
    variableExpensesPercent: number;
    divisor: number | null;
    divisorValid: boolean;
    /** Multiplicador equivalente ao divisor (1 / divisor). */
    divisorAsMultiplier: number | null;
    multiplier: number;
    priceByDivisor: number | null;
    priceByMultiplier: number;
    /** Método realmente aplicado (pode cair para multiplicador se o divisor for inválido). */
    appliedMode: MarkupMode;
  };
  pricing: {
    /** Preço sugerido pelo markup, antes do desconto. */
    suggestedPrice: number;
    discountPercent: number;
    discountValue: number;
    priceAfterDiscount: number;
    minimumOrderValue: number;
    minimumApplied: boolean;
    belowMinimum: boolean;
    /** Preço final do lote (já arredondado ao centavo por unidade). */
    finalPrice: number;
    unitPrice: number;
  };
  outcome: {
    taxes: number;
    netProfit: number;
    netMarginPercent: number;
    /** Preço final ÷ custo de produção. */
    effectiveMultiplier: number;
    marginStatus: MarginStatus;
  };
  /** Referências para o painel de desconto. */
  reference: {
    profitWithoutDiscount: number;
    marginWithoutDiscount: number;
    /** Preço em que o lucro é zero. */
    breakEvenPrice: number;
    /** Desconto máximo (%) antes de dar prejuízo. */
    maxDiscountBeforeLoss: number;
    /** Desconto máximo (%) mantendo a margem mínima de alerta. */
    maxDiscountKeepingAlertMargin: number;
  };
  /** Raio-X: para onde vai cada real do preço final. */
  breakdown: BreakdownSlice[];
  warnings: PricingWarning[];
  isValid: boolean;
}

/* ------------------------------------------------------------------ */
/* Comercial — Orçamentos                                              */
/* ------------------------------------------------------------------ */

export type QuoteStatus = 'pendente' | 'aprovado' | 'em_producao' | 'concluido' | 'rejeitado';

export type QuoteSource = 'simulador' | 'importacao_json' | 'duplicado' | 'seed';

export interface QuoteClient {
  name: string;
  /** Somente dígitos (DDD + número). */
  phone: string;
}

export interface QuoteStatusChange {
  status: QuoteStatus;
  at: string;
  note?: string;
}

export interface Quote {
  id: string;
  /** Sequencial numérico usado para gerar o código. */
  sequence: number;
  /** Código comercial, ex.: ORC-001. */
  code: string;
  status: QuoteStatus;
  statusHistory: QuoteStatusChange[];
  client: QuoteClient;
  projectName: string;
  notes: string;
  /** Payload de entrada (permite reabrir no simulador). */
  input: PricingInput;
  /** Snapshot do resultado no momento em que foi salvo. */
  result: PricingResult;
  /** Snapshot das configurações e materiais usados (histórico imutável). */
  settingsSnapshot: Pick<SystemSettings, 'machine' | 'financial'>;
  materialsSnapshot: MaterialPricingData[];
  source: QuoteSource;
  createdAt: string;
  updatedAt: string;
}

/** Dados necessários para criar um orçamento (o repositório gera id/código). */
export type QuoteDraft = Omit<Quote, 'id' | 'sequence' | 'code' | 'createdAt' | 'updatedAt' | 'statusHistory'> & {
  statusHistory?: QuoteStatusChange[];
};
