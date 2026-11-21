/**
 * Implementação HTTP dos contratos de repositório.
 * Os dados ficam no PostgreSQL do servidor SIGMOL; aqui apenas chamamos a API.
 */
import type { Material, Quote, SystemSettings } from '@/domain/types';
import type { Repositories } from '../contracts';
import { api, invalidate } from './apiClient';

const enc = encodeURIComponent;

export function createHttpRepositories(): Repositories {
  return {
    materials: {
      list: (options) => api<Material[]>(`/materials${options?.includeInactive ? '?includeInactive=1' : ''}`),
      async getById(id) {
        try {
          return await api<Material>(`/materials/${enc(id)}`);
        } catch (err) {
          if ((err as { status?: number }).status === 404) return undefined;
          throw err;
        }
      },
      async create(data) {
        const created = await api<Material>('/materials', { method: 'POST', body: data });
        invalidate('materials');
        return created;
      },
      async update(id, data) {
        const updated = await api<Material>(`/materials/${enc(id)}`, { method: 'PATCH', body: data });
        invalidate('materials');
        return updated;
      },
      async remove(id) {
        await api<void>(`/materials/${enc(id)}`, { method: 'DELETE' });
        invalidate('materials');
      },
    },

    settings: {
      get: () => api<SystemSettings>('/settings'),
      async saveMachine(machine) {
        const saved = await api<SystemSettings>('/settings/machine', { method: 'PUT', body: machine });
        invalidate('settings');
        return saved;
      },
      async saveFinancial(financial) {
        const saved = await api<SystemSettings>('/settings/financial', { method: 'PUT', body: financial });
        invalidate('settings');
        return saved;
      },
    },

    quotes: {
      list(filter) {
        const params = new URLSearchParams();
        if (filter?.status && filter.status !== 'todos') params.set('status', filter.status);
        if (filter?.search?.trim()) params.set('search', filter.search.trim());
        const qs = params.toString();
        return api<Quote[]>(`/quotes${qs ? `?${qs}` : ''}`);
      },
      async getById(id) {
        try {
          return await api<Quote>(`/quotes/${enc(id)}`);
        } catch (err) {
          if ((err as { status?: number }).status === 404) return undefined;
          throw err;
        }
      },
      async create(draft) {
        const created = await api<Quote>('/quotes', { method: 'POST', body: draft });
        invalidate('quotes');
        return created;
      },
      async update(id, patch) {
        const updated = await api<Quote>(`/quotes/${enc(id)}`, { method: 'PATCH', body: patch });
        invalidate('quotes');
        return updated;
      },
      async changeStatus(id, status, note) {
        const updated = await api<Quote>(`/quotes/${enc(id)}/status`, { method: 'POST', body: { status, note } });
        invalidate('quotes');
        return updated;
      },
      async remove(id) {
        await api<void>(`/quotes/${enc(id)}`, { method: 'DELETE' });
        invalidate('quotes');
      },
    },
  };
}

export interface ServerHealth {
  ok: boolean;
  database: string;
  resetEnabled: boolean;
}

export const getServerHealth = () => api<ServerHealth>('/health');

/** Apaga todos os dados do servidor e recria os dados iniciais (se o servidor permitir). */
export async function resetDatabase(): Promise<void> {
  await api<void>('/admin/reset', { method: 'POST' });
  invalidate();
}
