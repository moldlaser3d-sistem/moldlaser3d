import pg from 'pg';

// NUMERIC (oid 1700) e BIGINT (oid 20) chegam como string no driver; o domínio usa number.
pg.types.setTypeParser(1700, (v) => Number.parseFloat(v));
pg.types.setTypeParser(20, (v) => Number.parseInt(v, 10));

export type Pool = pg.Pool;
export type PoolClient = pg.PoolClient;
/** Qualquer coisa que execute SQL: o pool ou um cliente dentro de uma transação. */
export type Queryable = pg.Pool | pg.PoolClient;

export function createPool(connectionString: string, max = 10): pg.Pool {
  const pool = new pg.Pool({ connectionString, max, idleTimeoutMillis: 30_000 });
  pool.on('error', (err) => console.error('[db] erro em conexão ociosa:', err.message));
  return pool;
}

/** Executa `fn` dentro de uma transação (BEGIN/COMMIT, ROLLBACK em caso de erro). */
export async function withTransaction<T>(pool: pg.Pool, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Aguarda o PostgreSQL aceitar conexões. Na inicialização do Windows o serviço do
 * banco pode subir alguns segundos depois do SIGMOL, então tentamos por um tempo.
 */
export async function waitForDatabase(pool: pg.Pool, timeoutMs = 5 * 60_000): Promise<void> {
  const started = Date.now();
  let attempt = 0;
  for (;;) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      attempt += 1;
      if (Date.now() - started > timeoutMs) throw err;
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[db] banco indisponível (tentativa ${attempt}): ${message}. Nova tentativa em 3s...`);
      await sleep(3000);
    }
  }
}
