/** Utilitários numéricos puros usados pelo domínio (sem dependência de UI). */

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatBRL(value: number): string {
  return brl.format(Number.isFinite(value) ? value : 0);
}

/** Arredonda ao centavo (meio para cima). */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Arredonda PARA CIMA ao centavo, tolerando ruído de ponto flutuante (2.1300000001 → 2.13). */
export function ceilCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const cents = Math.round(value * 100 * 1e6) / 1e6;
  return Math.ceil(cents) / 100;
}

export function safeDiv(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  return numerator / denominator;
}

/** Converte valores inválidos ou negativos em zero. */
export function nonNegative(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}
