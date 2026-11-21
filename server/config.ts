/**
 * Configuração do servidor, lida de variáveis de ambiente.
 * Em produção o instalador grava o arquivo `.env` na raiz do projeto.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export interface ServerConfig {
  databaseUrl: string;
  /** Máximo de conexões simultâneas com o banco. */
  databasePoolMax: number;
  host: string;
  port: number;
  /** Pasta com o front-end compilado (`npm run build`). Vazio = não servir arquivos. */
  staticDir: string | null;
  /** Libera o botão "Reset" (apaga tudo). Desligado em produção. */
  allowReset: boolean;
  /** Grava os 2 orçamentos de exemplo no primeiro seed. */
  exampleQuotes: boolean;
}

const flag = (value: string | undefined, fallback: boolean) =>
  value === undefined || value === '' ? fallback : ['1', 'true', 'sim', 'yes'].includes(value.toLowerCase());

export function loadConfig(root = process.cwd()): ServerConfig {
  const envFile = resolve(root, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const env = process.env;
  const staticDir = resolve(root, env.SIGMOL_STATIC_DIR ?? 'dist');
  return {
    databaseUrl: env.DATABASE_URL ?? 'postgres://sigmol:sigmol@localhost:5432/sigmol',
    databasePoolMax: Number(env.SIGMOL_DB_POOL_MAX ?? 10),
    host: env.SIGMOL_HOST ?? '127.0.0.1',
    port: Number(env.SIGMOL_PORT ?? 3210),
    staticDir: existsSync(resolve(staticDir, 'index.html')) ? staticDir : null,
    allowReset: flag(env.SIGMOL_PERMITIR_RESET, false),
    exampleQuotes: flag(env.SIGMOL_DADOS_EXEMPLO, false),
  };
}
