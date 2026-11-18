/**
 * Ponto único de troca da infraestrutura de dados.
 *
 * Hoje: Dexie/IndexedDB (roda 100% no navegador).
 * Amanhã: `createHttpRepositories(apiBaseUrl)` com as mesmas interfaces.
 */
import { createDexieRepositories } from './dexie/dexieRepositories';
import { db } from './db';

export const repositories = createDexieRepositories(db);

export type * from './contracts';
export { resetDatabase } from './db';
