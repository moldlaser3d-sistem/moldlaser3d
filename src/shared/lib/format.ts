export { formatBRL as formatCurrency } from '@/domain/money';

const numberFormatters = new Map<string, Intl.NumberFormat>();

function getNumberFormatter(min: number, max: number): Intl.NumberFormat {
  const key = `${min}-${max}`;
  let formatter = numberFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max });
    numberFormatters.set(key, formatter);
  }
  return formatter;
}

export function formatNumber(value: number, maxDecimals = 2, minDecimals = 0): string {
  return getNumberFormatter(minDecimals, maxDecimals).format(Number.isFinite(value) ? value : 0);
}

export function formatPercent(value: number, decimals = 1): string {
  return `${formatNumber(value, decimals, decimals)}%`;
}

/** Valores unitários pequenos com 4 casas (R$ 0,0217/cm², R$ 0,0988/min). */
export function formatPreciseCurrency(value: number, decimals = 4): string {
  return `R$ ${formatNumber(value, decimals, decimals)}`;
}

export const formatCostPerCm2 = (value: number) => formatPreciseCurrency(value, 4);

const dateFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return dateTimeFormatter.format(new Date(iso));
}

/** 754 s → "12 min 34 s". */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
  if (m > 0) return s > 0 ? `${m} min ${s} s` : `${m} min`;
  return `${s} s`;
}

/** Minutos (com fração) → "1 h 05 min" / "35 min". */
export function formatMinutes(minutes: number): string {
  return formatDuration(minutes * 60);
}
