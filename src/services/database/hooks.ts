/**
 * Hooks reativos de leitura.
 * Usam `useLiveQuery` (Dexie) chamando os REPOSITÓRIOS — as telas nunca tocam o Dexie.
 * Ao migrar para REST, reimplemente estes hooks com React Query/SWR mantendo as assinaturas.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import type { Material, Quote, SystemSettings } from '@/domain/types';
import type { QuoteFilter } from './contracts';
import { repositories } from './index';

export function useMaterials(options?: { includeInactive?: boolean }): Material[] | undefined {
  const includeInactive = options?.includeInactive ?? false;
  return useLiveQuery(() => repositories.materials.list({ includeInactive }), [includeInactive]);
}

export function useSettings(): SystemSettings | undefined {
  return useLiveQuery(() => repositories.settings.get(), []);
}

export function useQuotes(filter?: QuoteFilter): Quote[] | undefined {
  const status = filter?.status ?? 'todos';
  const search = filter?.search ?? '';
  return useLiveQuery(() => repositories.quotes.list({ status, search }), [status, search]);
}

export function useQuote(id: string | null | undefined): Quote | undefined | null {
  return useLiveQuery(async () => (id ? ((await repositories.quotes.getById(id)) ?? null) : null), [id]);
}
