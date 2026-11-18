import type { QuoteStatus } from './types';

export interface QuoteStatusMeta {
  value: QuoteStatus;
  label: string;
  /** Classes Tailwind do badge. */
  badgeClass: string;
  dotClass: string;
  /** Conta como venda ganha (conversão / lucro previsto). */
  isWon: boolean;
  /** Ordem no funil. */
  order: number;
}

export const QUOTE_STATUS: Record<QuoteStatus, QuoteStatusMeta> = {
  pendente: {
    value: 'pendente',
    label: 'Pendente',
    badgeClass: 'bg-accent-50 text-accent-700 ring-accent-200',
    dotClass: 'bg-accent',
    isWon: false,
    order: 0,
  },
  aprovado: {
    value: 'aprovado',
    label: 'Aprovado',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dotClass: 'bg-emerald-500',
    isWon: true,
    order: 1,
  },
  em_producao: {
    value: 'em_producao',
    label: 'Em Produção',
    badgeClass: 'bg-secondary-50 text-secondary-700 ring-secondary-200',
    dotClass: 'bg-secondary',
    isWon: true,
    order: 2,
  },
  concluido: {
    value: 'concluido',
    label: 'Concluído',
    badgeClass: 'bg-slate-100 text-slate-700 ring-slate-200',
    dotClass: 'bg-slate-500',
    isWon: true,
    order: 3,
  },
  rejeitado: {
    value: 'rejeitado',
    label: 'Rejeitado',
    badgeClass: 'bg-red-50 text-red-700 ring-red-200',
    dotClass: 'bg-red-500',
    isWon: false,
    order: 4,
  },
};

export const QUOTE_STATUS_LIST: QuoteStatusMeta[] = Object.values(QUOTE_STATUS).sort((a, b) => a.order - b.order);

export function formatQuoteCode(sequence: number): string {
  return `ORC-${String(sequence).padStart(3, '0')}`;
}
