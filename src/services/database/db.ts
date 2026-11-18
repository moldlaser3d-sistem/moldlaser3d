import Dexie, { type EntityTable } from 'dexie';
import type { Material, Quote, SystemSettings } from '@/domain/types';
import { populateSeed } from './seed';

export interface MetaEntry {
  key: string;
  value: number | string | boolean;
}

/**
 * Banco local (IndexedDB) do SIGMOL.
 * Esquema pensado para espelhar tabelas relacionais de um futuro PostgreSQL:
 *   materials(id PK, name, type, active)
 *   settings(id PK)
 *   quotes(id PK, sequence UNIQUE, code UNIQUE, status, createdAt, updatedAt)
 *   meta(key PK) — contadores/sequências
 */
export class SigmolDatabase extends Dexie {
  materials!: EntityTable<Material, 'id'>;
  settings!: EntityTable<SystemSettings, 'id'>;
  quotes!: EntityTable<Quote, 'id'>;
  meta!: EntityTable<MetaEntry, 'key'>;

  constructor() {
    super('sigmol');
    this.version(1).stores({
      materials: 'id, name, type, active',
      settings: 'id',
      quotes: 'id, &sequence, &code, status, createdAt, updatedAt',
      meta: 'key',
    });
    // Seed automático na primeira execução (criação do banco).
    this.on('populate', (tx) => populateSeed(tx));
  }
}

export const db = new SigmolDatabase();

/** Apaga o banco local. Na próxima abertura o seed é recriado (recarregue a página). */
export async function resetDatabase(): Promise<void> {
  await db.delete();
}
