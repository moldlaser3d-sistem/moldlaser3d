/**
 * Ponto de entrada do servidor SIGMOL.
 *  1. lê a configuração (.env)
 *  2. espera o PostgreSQL ficar disponível
 *  3. aplica migrações pendentes e o seed inicial
 *  4. sobe a API + front-end em http://SIGMOL_HOST:SIGMOL_PORT
 */
import { createNotifier, loadNotifierConfig } from './auth/notifier';
import { AuthService, seedUsers } from './auth/service';
import { loadConfig } from './config';
import { runMigrations } from './db/migrate';
import { createPool, waitForDatabase } from './db/pool';
import { createPgRepositories, resetToSeed, seedIfEmpty } from './db/repositories';
import { createApp } from './http/app';
import { ChangeHub } from './http/events';
import { setupFileLogging } from './logger';

const log = (msg: string) => console.log(`${new Date().toISOString()} [sigmol] ${msg}`);

async function main() {
  const config = loadConfig();
  setupFileLogging(process.env.SIGMOL_LOG_DIR);
  const safeUrl = config.databaseUrl.replace(/\/\/([^:/]+):[^@]+@/, '//$1:****@');
  log(`conectando ao banco ${safeUrl}`);

  const pool = createPool(config.databaseUrl, config.databasePoolMax);
  // Espera o PostgreSQL pelo tempo que for preciso (ele pode subir depois do SIGMOL no boot).
  await waitForDatabase(pool, Number.POSITIVE_INFINITY);

  const applied = await runMigrations(pool);
  log(applied.length ? `migrações aplicadas: ${applied.join(', ')}` : 'esquema do banco atualizado');
  if (await seedIfEmpty(pool, { exampleQuotes: config.exampleQuotes })) log('dados iniciais gravados');
  if (await seedUsers(pool)) log('usuários iniciais criados (senha inicial 12345678, troca obrigatória no 1º acesso)');

  const notifier = createNotifier(loadNotifierConfig());
  const channels = notifier.channels();
  log(channels.length ? `recuperação de senha por: ${channels.join(', ')}` : 'recuperação de senha por e-mail/WhatsApp não configurada');

  const hub = new ChangeHub();
  const app = createApp({
    repositories: createPgRepositories(pool),
    auth: new AuthService(pool, notifier),
    hub,
    staticDir: config.staticDir,
    allowReset: config.allowReset,
    reset: () => resetToSeed(pool, { exampleQuotes: config.exampleQuotes }),
    checkDatabase: async () => {
      await pool.query('SELECT 1');
    },
  });

  const server = app.listen(config.port, config.host, () => {
    log(`servidor no ar em http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`);
    if (!config.staticDir) log('front-end não compilado: apenas a API está disponível (rode "npm run build")');
  });

  const shutdown = (signal: string) => {
    log(`encerrando (${signal})...`);
    hub.closeAll();
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error(`${new Date().toISOString()} [sigmol] falha ao iniciar:`, err);
  // Código ≠ 0: o script de serviço (sigmol-servidor.cmd) reinicia o servidor em 5 s.
  process.exit(1);
});
