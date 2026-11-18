/**
 * Contratos (interfaces) da camada de persistência.
 *
 * A UI e os serviços dependem APENAS destas interfaces. Hoje a implementação é
 * Dexie/IndexedDB (./dexie). Para migrar para um backend REST/GraphQL
 * (Node.js + PostgreSQL), basta criar implementações HTTP destas mesmas
 * interfaces e trocá-las em ./index.ts — nenhuma tela precisa mudar.
 */

import type {
  FinancialSettings,
  MachineSettings,
  Material,
  Quote,
  QuoteDraft,
  QuoteStatus,
  SystemSettings,
} from '@/domain/types';

export type MaterialInput = Omit<Material, 'id' | 'createdAt' | 'updatedAt'>;

export interface MaterialRepository {
  list(options?: { includeInactive?: boolean }): Promise<Material[]>;
  getById(id: string): Promise<Material | undefined>;
  create(data: MaterialInput): Promise<Material>;
  update(id: string, data: Partial<MaterialInput>): Promise<Material>;
  remove(id: string): Promise<void>;
}

export interface SettingsRepository {
  get(): Promise<SystemSettings>;
  saveMachine(machine: MachineSettings): Promise<SystemSettings>;
  saveFinancial(financial: FinancialSettings): Promise<SystemSettings>;
}

export interface QuoteFilter {
  status?: QuoteStatus | 'todos';
  search?: string;
}

export interface QuoteRepository {
  list(filter?: QuoteFilter): Promise<Quote[]>;
  getById(id: string): Promise<Quote | undefined>;
  /** Cria o orçamento gerando, de forma atômica, o sequencial e o código (#ORC-001). */
  create(draft: QuoteDraft): Promise<Quote>;
  update(id: string, patch: Partial<QuoteDraft>): Promise<Quote>;
  changeStatus(id: string, status: QuoteStatus, note?: string): Promise<Quote>;
  remove(id: string): Promise<void>;
}

export interface Repositories {
  materials: MaterialRepository;
  settings: SettingsRepository;
  quotes: QuoteRepository;
}
