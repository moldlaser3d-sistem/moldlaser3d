/**
 * Desenvolvimento SEM instalar o PostgreSQL: sobe um PostgreSQL embutido (PGlite)
 * e o servidor SIGMOL apontando para ele.
 *
 *   npm run dev:embutido      (em outro terminal: npm run dev)
 *
 * Os dados ficam em ./.pgdata-dev (apague a pasta para recomeçar do zero).
 * NÃO use em produção: o PGlite aceita uma conexão por vez e serve só para testes.
 */
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const PORT = Number(process.env.SIGMOL_PGLITE_PORT ?? 54329);
const dataDir = process.env.SIGMOL_PGLITE_DIR ?? './.pgdata-dev';

const db = await PGlite.create(dataDir);
const socket = new PGLiteSocketServer({ db, port: PORT, host: '127.0.0.1' });
await socket.start();
console.log(`[pglite] PostgreSQL embutido em 127.0.0.1:${PORT} (dados em ${dataDir})`);

process.env.DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${PORT}/postgres?sslmode=disable`;
process.env.SIGMOL_DB_POOL_MAX = '1';
process.env.SIGMOL_PERMITIR_RESET ??= 'true';
process.env.SIGMOL_DADOS_EXEMPLO ??= 'true';
// Sem e-mail/WhatsApp configurados, o código de recuperação aparece no console.
process.env.SIGMOL_RECUPERACAO_CONSOLE ??= 'true';

await import('../server/main');
