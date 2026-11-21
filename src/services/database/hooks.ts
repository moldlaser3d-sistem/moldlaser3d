/**
 * Hooks reativos de leitura.
 * Buscam os dados pela API e recarregam sozinhos quando o recurso muda —
 * seja neste navegador, seja em outro computador (avisos via /api/events).
 * Retornam `undefined` enquanto a primeira resposta não chega.
 */
import { useEffect, useRef, useState } from 'react';
import type { Material, Quote, SystemSettings } from '@/domain/types';
import type { QuoteFilter } from './contracts';
import { type ChangeTopic, subscribe } from './http/apiClient';
import { repositories } from './index';

function useLiveApi<T>(topic: ChangeTopic, fetcher: () => Promise<T>, deps: readonly unknown[]): T | undefined {
  const [state, setState] = useState<{ key: string; value: T | undefined }>({ key: '', value: undefined });
  const key = JSON.stringify(deps);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    let active = true;
    let requestId = 0;
    const load = () => {
      const current = ++requestId;
      fetcherRef.current().then(
        (value) => {
          if (active && current === requestId) setState({ key, value });
        },
        (err: unknown) => console.error(`[SIGMOL] falha ao carregar ${topic}:`, err),
      );
    };
    load();
    const unsubscribe = subscribe((topics) => {
      if (topics.includes(topic)) load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [topic, key]);

  // Ao trocar de filtro/id, não mostra o resultado do filtro anterior.
  return state.key === key ? state.value : undefined;
}

export function useMaterials(options?: { includeInactive?: boolean }): Material[] | undefined {
  const includeInactive = options?.includeInactive ?? false;
  return useLiveApi('materials', () => repositories.materials.list({ includeInactive }), [includeInactive]);
}

export function useSettings(): SystemSettings | undefined {
  return useLiveApi('settings', () => repositories.settings.get(), []);
}

export function useQuotes(filter?: QuoteFilter): Quote[] | undefined {
  const status = filter?.status ?? 'todos';
  const search = filter?.search ?? '';
  return useLiveApi('quotes', () => repositories.quotes.list({ status, search }), [status, search]);
}

export function useQuote(id: string | null | undefined): Quote | undefined | null {
  return useLiveApi(
    'quotes',
    async () => (id ? ((await repositories.quotes.getById(id)) ?? null) : null),
    [id ?? null],
  );
}
