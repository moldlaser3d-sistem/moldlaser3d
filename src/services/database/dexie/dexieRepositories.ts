/**
 * Implementações Dexie (IndexedDB) dos contratos de repositório.
 * Para migrar para API REST, crie `http/httpRepositories.ts` com as mesmas
 * interfaces e troque a exportação em `../index.ts`.
 */

import { DEFAULT_FINANCIAL_SETTINGS, DEFAULT_MACHINE_SETTINGS } from '@/domain/defaults';
import { formatQuoteCode } from '@/domain/quoteStatus';
import type { FinancialSettings, MachineSettings, Quote, QuoteDraft, QuoteStatus, SystemSettings } from '@/domain/types';
import { createId, nowIso } from '@/shared/lib/id';
import type {
  MaterialInput,
  MaterialRepository,
  QuoteFilter,
  QuoteRepository,
  Repositories,
  SettingsRepository,
} from '../contracts';
import type { SigmolDatabase } from '../db';

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function createDexieRepositories(db: SigmolDatabase): Repositories {
  /* ---------------------------- Materiais ---------------------------- */
  const materials: MaterialRepository = {
    async list(options) {
      const all = await db.materials.toArray();
      return all
        .filter((m) => options?.includeInactive || m.active)
        .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'pt-BR'));
    },
    getById: (id) => db.materials.get(id),
    async create(data: MaterialInput) {
      const now = nowIso();
      const material = { ...data, id: createId(), createdAt: now, updatedAt: now };
      await db.materials.add(material);
      return material;
    },
    async update(id, data) {
      await db.materials.update(id, { ...data, updatedAt: nowIso() });
      const updated = await db.materials.get(id);
      if (!updated) throw new Error(`Material ${id} não encontrado.`);
      return updated;
    },
    async remove(id) {
      await db.materials.delete(id);
    },
  };

  /* -------------------------- Configurações -------------------------- */
  const withDefaults = (stored?: SystemSettings): SystemSettings => ({
    id: 'default',
    // Mescla com os padrões para tolerar campos novos em versões futuras.
    machine: { ...DEFAULT_MACHINE_SETTINGS, ...stored?.machine },
    financial: { ...DEFAULT_FINANCIAL_SETTINGS, ...stored?.financial },
    updatedAt: stored?.updatedAt ?? nowIso(),
  });

  const settings: SettingsRepository = {
    async get() {
      return withDefaults(await db.settings.get('default'));
    },
    async saveMachine(machine: MachineSettings) {
      const next = { ...withDefaults(await db.settings.get('default')), machine, updatedAt: nowIso() };
      await db.settings.put(next);
      return next;
    },
    async saveFinancial(financial: FinancialSettings) {
      const next = { ...withDefaults(await db.settings.get('default')), financial, updatedAt: nowIso() };
      await db.settings.put(next);
      return next;
    },
  };

  /* --------------------------- Orçamentos ---------------------------- */
  const quotes: QuoteRepository = {
    async list(filter?: QuoteFilter) {
      let all = await db.quotes.orderBy('sequence').reverse().toArray();
      if (filter?.status && filter.status !== 'todos') {
        all = all.filter((q) => q.status === filter.status);
      }
      const term = filter?.search?.trim();
      if (term) {
        const needle = normalize(term);
        const digits = term.replace(/\D/g, '');
        all = all.filter(
          (q) =>
            normalize(`${q.code} ${q.client.name} ${q.projectName}`).includes(needle) ||
            (digits.length >= 3 && q.client.phone.includes(digits)),
        );
      }
      return all;
    },

    getById: (id) => db.quotes.get(id),

    async create(draft: QuoteDraft) {
      return db.transaction('rw', db.quotes, db.meta, async () => {
        const counter = await db.meta.get('quoteSequence');
        const last = await db.quotes.orderBy('sequence').last();
        const sequence = Math.max(Number(counter?.value ?? 0), last?.sequence ?? 0) + 1;
        const now = nowIso();
        const quote: Quote = {
          ...draft,
          id: createId(),
          sequence,
          code: formatQuoteCode(sequence),
          statusHistory: draft.statusHistory ?? [{ status: draft.status, at: now }],
          createdAt: now,
          updatedAt: now,
        };
        await db.quotes.add(quote);
        await db.meta.put({ key: 'quoteSequence', value: sequence });
        return quote;
      });
    },

    async update(id, patch) {
      const current = await db.quotes.get(id);
      if (!current) throw new Error(`Orçamento ${id} não encontrado.`);
      const next: Quote = { ...current, ...patch, id, updatedAt: nowIso() };
      await db.quotes.put(next);
      return next;
    },

    async changeStatus(id, status: QuoteStatus, note?: string) {
      const current = await db.quotes.get(id);
      if (!current) throw new Error(`Orçamento ${id} não encontrado.`);
      const at = nowIso();
      const next: Quote = {
        ...current,
        status,
        statusHistory: [...current.statusHistory, { status, at, ...(note ? { note } : {}) }],
        updatedAt: at,
      };
      await db.quotes.put(next);
      return next;
    },

    async remove(id) {
      await db.quotes.delete(id);
    },
  };

  return { materials, settings, quotes };
}
