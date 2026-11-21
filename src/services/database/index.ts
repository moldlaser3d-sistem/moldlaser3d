/**
 * Ponto único de troca da infraestrutura de dados.
 *
 * Os dados ficam no PostgreSQL, acessado pelo servidor SIGMOL (pasta `server/`)
 * através da API REST em `/api`. As telas só enxergam as interfaces de ./contracts.
 */
import { createHttpRepositories } from './http/httpRepositories';

export const repositories = createHttpRepositories();

export type * from './contracts';
export { getServerHealth, resetDatabase, type ServerHealth } from './http/httpRepositories';
export { ApiError, connection } from './http/apiClient';
