export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/** Máscara de telefone BR: (XX) XXXXX-XXXX (celular) ou (XX) XXXX-XXXX (fixo). */
export function maskPhone(value: string): string {
  const d = digitsOnly(value).slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function isValidBrazilPhone(value: string): boolean {
  const d = digitsOnly(value);
  return d.length === 10 || d.length === 11;
}

/**
 * Converte texto digitado (aceita vírgula ou ponto decimal) em número.
 * "1.234,56" → 1234.56 · "12,5" → 12.5 · "" → null
 */
export function parseLocaleNumber(raw: string): number | null {
  let text = raw.trim().replace(/\s/g, '').replace(/^R\$/, '');
  if (text === '' || text === '-' || text === ',' || text === '.') return null;
  if (text.includes(',') && text.includes('.')) {
    text = text.replace(/\./g, '').replace(',', '.');
  } else {
    text = text.replace(',', '.');
  }
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}
