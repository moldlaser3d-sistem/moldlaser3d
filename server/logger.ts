/**
 * Quando SIGMOL_LOG_DIR estiver definido, copia tudo que o servidor escreve no
 * console para logs/sigmol-AAAA-MM-DD.log (um arquivo por dia) e apaga os
 * arquivos com mais de 30 dias.
 */
import { appendFile, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { format } from 'node:util';

const KEEP_DAYS = 30;

export function setupFileLogging(dir: string | undefined): void {
  if (!dir) return;
  mkdirSync(dir, { recursive: true });

  const write = (level: string, args: unknown[]) => {
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const text = format(...args);
    // Mensagens do servidor já começam com data/hora; as demais ganham uma.
    const line = /^\d{4}-\d{2}-\d{2}T/.test(text) ? `${text}\n` : `${now.toISOString()} ${level} ${text}\n`;
    appendFile(join(dir, `sigmol-${day}.log`), line, () => undefined);
  };

  for (const level of ['log', 'warn', 'error'] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      write(level.toUpperCase(), args);
    };
  }

  try {
    const limit = Date.now() - KEEP_DAYS * 86_400_000;
    for (const name of readdirSync(dir)) {
      const file = join(dir, name);
      if (name.endsWith('.log') && statSync(file).mtimeMs < limit) unlinkSync(file);
    }
  } catch {
    /* limpeza é opcional */
  }
}
