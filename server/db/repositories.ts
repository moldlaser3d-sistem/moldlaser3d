/**
 * Implementação PostgreSQL dos contratos de repositório (src/services/database/contracts.ts).
 * São as MESMAS interfaces que o front-end usa; o front fala com elas via HTTP.
 */
import { randomUUID } from 'node:crypto';
import { DEFAULT_FINANCIAL_SETTINGS, DEFAULT_MACHINE_SETTINGS } from '../../src/domain/defaults';
import { formatQuoteCode } from '../../src/domain/quoteStatus';
import type {
  FinancialSettings,
  MachineSettings,
  Material,
  Quote,
  QuoteDraft,
  QuoteStatus,
  QuoteStatusChange,
  SystemSettings,
} from '../../src/domain/types';
import type {
  MaterialInput,
  MaterialRepository,
  QuoteRepository,
  Repositories,
  SettingsRepository,
} from '../../src/services/database/contracts';
import { type Pool, type Queryable, withTransaction } from './pool';
import { buildSeedQuotes, SEED_MATERIALS, SEED_SETTINGS } from './seed';

export class NotFoundError extends Error {}

const iso = (value: Date | string) => (value instanceof Date ? value : new Date(value)).toISOString();

/* ------------------------------------------------------------------ */
/* Materiais                                                           */
/* ------------------------------------------------------------------ */

interface MaterialRow {
  id: string;
  name: string;
  type: Material['type'];
  thickness_mm: number;
  sheet_width_cm: number;
  sheet_height_cm: number;
  sheet_price: number;
  quantity: number;
  weight_g: number;
  color_name: string;
  color: string;
  finish: Material['finish'];
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

const toMaterial = (r: MaterialRow): Material => ({
  id: r.id,
  name: r.name,
  type: r.type,
  thicknessMm: r.thickness_mm,
  sheetWidthCm: r.sheet_width_cm,
  sheetHeightCm: r.sheet_height_cm,
  sheetPrice: r.sheet_price,
  quantity: r.quantity,
  weightG: r.weight_g,
  colorName: r.color_name,
  color: r.color,
  finish: r.finish,
  active: r.active,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

const MATERIAL_COLUMNS: Record<keyof MaterialInput, string> = {
  name: 'name',
  type: 'type',
  thicknessMm: 'thickness_mm',
  sheetWidthCm: 'sheet_width_cm',
  sheetHeightCm: 'sheet_height_cm',
  sheetPrice: 'sheet_price',
  quantity: 'quantity',
  weightG: 'weight_g',
  colorName: 'color_name',
  color: 'color',
  finish: 'finish',
  active: 'active',
};

async function insertMaterial(db: Queryable, m: Material): Promise<Material> {
  const { rows } = await db.query<MaterialRow>(
    `INSERT INTO materials (id, name, type, thickness_mm, sheet_width_cm, sheet_height_cm, sheet_price,
                            quantity, weight_g, color, color_name, finish, active, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [
      m.id,
      m.name,
      m.type,
      m.thicknessMm,
      m.sheetWidthCm,
      m.sheetHeightCm,
      m.sheetPrice,
      m.quantity ?? 1,
      m.weightG ?? 0,
      m.color,
      m.colorName ?? '',
      m.finish,
      m.active,
      m.createdAt,
      m.updatedAt,
    ],
  );
  return toMaterial(rows[0]);
}

/* ------------------------------------------------------------------ */
/* Orçamentos                                                          */
/* ------------------------------------------------------------------ */

interface QuoteRow {
  id: string;
  sequence: number;
  code: string;
  status: QuoteStatus;
  client_name: string;
  client_phone: string;
  project_name: string;
  notes: string;
  input: Quote['input'];
  result: Quote['result'];
  settings_snapshot: Quote['settingsSnapshot'];
  materials_snapshot: Quote['materialsSnapshot'];
  source: Quote['source'];
  created_at: Date;
  updated_at: Date;
  history: Array<{ status: QuoteStatus; at: string; note: string | null }> | null;
}

/** SELECT base que já traz o histórico de status agregado em JSON, na ordem cronológica. */
const QUOTE_SELECT = `
  SELECT q.*,
         (SELECT json_agg(json_build_object('status', h.status, 'at', h.changed_at, 'note', h.note)
                          ORDER BY h.changed_at, h.id)
            FROM quote_status_history h WHERE h.quote_id = q.id) AS history
    FROM quotes q`;

const toQuote = (r: QuoteRow): Quote => ({
  id: r.id,
  sequence: r.sequence,
  code: r.code,
  status: r.status,
  statusHistory: (r.history ?? []).map(
    (h): QuoteStatusChange => ({ status: h.status, at: iso(h.at), ...(h.note ? { note: h.note } : {}) }),
  ),
  client: { name: r.client_name, phone: r.client_phone },
  projectName: r.project_name,
  notes: r.notes,
  input: r.input,
  result: r.result,
  settingsSnapshot: r.settings_snapshot,
  materialsSnapshot: r.materials_snapshot,
  source: r.source,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

async function fetchQuote(db: Queryable, id: string): Promise<Quote | undefined> {
  const { rows } = await db.query<QuoteRow>(`${QUOTE_SELECT} WHERE q.id = $1`, [id]);
  return rows[0] ? toQuote(rows[0]) : undefined;
}

async function replaceHistory(db: Queryable, quoteId: string, history: QuoteStatusChange[]): Promise<void> {
  await db.query('DELETE FROM quote_status_history WHERE quote_id = $1', [quoteId]);
  for (const h of history) {
    await db.query('INSERT INTO quote_status_history (quote_id, status, changed_at, note) VALUES ($1,$2,$3,$4)', [
      quoteId,
      h.status,
      h.at,
      h.note ?? null,
    ]);
  }
}

async function insertQuote(db: Queryable, q: Quote): Promise<void> {
  await db.query(
    `INSERT INTO quotes (id, sequence, code, status, client_name, client_phone, project_name, notes,
                         input, result, settings_snapshot, materials_snapshot, source, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      q.id,
      q.sequence,
      q.code,
      q.status,
      q.client.name,
      q.client.phone,
      q.projectName,
      q.notes,
      JSON.stringify(q.input),
      JSON.stringify(q.result),
      JSON.stringify(q.settingsSnapshot),
      JSON.stringify(q.materialsSnapshot),
      q.source,
      q.createdAt,
      q.updatedAt,
    ],
  );
  await replaceHistory(db, q.id, q.statusHistory);
}

/* ------------------------------------------------------------------ */
/* Fábrica                                                             */
/* ------------------------------------------------------------------ */

export function createPgRepositories(pool: Pool): Repositories {
  const materials: MaterialRepository = {
    async list(options) {
      const { rows } = await pool.query<MaterialRow>(
        `SELECT * FROM materials WHERE ($1::boolean OR active) ORDER BY type, name COLLATE "C"`,
        [options?.includeInactive ?? false],
      );
      // Ordenação final em JS para respeitar o pt-BR, como na versão anterior.
      return rows
        .map(toMaterial)
        .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'pt-BR'));
    },
    async getById(id) {
      const { rows } = await pool.query<MaterialRow>('SELECT * FROM materials WHERE id = $1', [id]);
      return rows[0] ? toMaterial(rows[0]) : undefined;
    },
    async create(data) {
      const now = new Date().toISOString();
      return insertMaterial(pool, { ...data, id: randomUUID(), createdAt: now, updatedAt: now });
    },
    async update(id, data) {
      const sets: string[] = [];
      const values: unknown[] = [];
      for (const [key, column] of Object.entries(MATERIAL_COLUMNS) as Array<[keyof MaterialInput, string]>) {
        if (data[key] !== undefined) {
          values.push(data[key]);
          sets.push(`${column} = $${values.length}`);
        }
      }
      values.push(id);
      const { rows } = await pool.query<MaterialRow>(
        `UPDATE materials SET ${[...sets, 'updated_at = now()'].join(', ')} WHERE id = $${values.length} RETURNING *`,
        values,
      );
      if (!rows[0]) throw new NotFoundError(`Material ${id} não encontrado.`);
      return toMaterial(rows[0]);
    },
    async remove(id) {
      await pool.query('DELETE FROM materials WHERE id = $1', [id]);
    },
  };

  const readSettings = async (db: Queryable): Promise<SystemSettings> => {
    const { rows } = await db.query<{ machine: MachineSettings; financial: FinancialSettings; updated_at: Date }>(
      `SELECT machine, financial, updated_at FROM settings WHERE id = 'default'`,
    );
    const stored = rows[0];
    return {
      id: 'default',
      // Mescla com os padrões para tolerar campos novos em versões futuras.
      machine: { ...DEFAULT_MACHINE_SETTINGS, ...stored?.machine },
      financial: { ...DEFAULT_FINANCIAL_SETTINGS, ...stored?.financial },
      updatedAt: stored ? iso(stored.updated_at) : new Date().toISOString(),
    };
  };

  const writeSettings = async (patch: { machine?: MachineSettings; financial?: FinancialSettings }) =>
    withTransaction(pool, async (client) => {
      const current = await readSettings(client);
      const next = { ...current, ...patch };
      await client.query(
        `INSERT INTO settings (id, machine, financial, updated_at) VALUES ('default', $1, $2, now())
         ON CONFLICT (id) DO UPDATE SET machine = EXCLUDED.machine, financial = EXCLUDED.financial, updated_at = now()`,
        [JSON.stringify(next.machine), JSON.stringify(next.financial)],
      );
      return readSettings(client);
    });

  const settings: SettingsRepository = {
    get: () => readSettings(pool),
    saveMachine: (machine) => writeSettings({ machine }),
    saveFinancial: (financial) => writeSettings({ financial }),
  };

  const quotes: QuoteRepository = {
    async list(filter) {
      const where: string[] = [];
      const values: unknown[] = [];
      if (filter?.status && filter.status !== 'todos') {
        values.push(filter.status);
        where.push(`q.status = $${values.length}`);
      }
      const term = filter?.search?.trim();
      if (term) {
        values.push(`%${term}%`);
        const textCond = `sigmol_normalize(q.code || ' ' || q.client_name || ' ' || q.project_name) LIKE sigmol_normalize($${values.length})`;
        const digits = term.replace(/\D/g, '');
        if (digits.length >= 3) {
          values.push(`%${digits}%`);
          where.push(`(${textCond} OR q.client_phone LIKE $${values.length})`);
        } else {
          where.push(textCond);
        }
      }
      const sql = `${QUOTE_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY q.sequence DESC`;
      const { rows } = await pool.query<QuoteRow>(sql, values);
      return rows.map(toQuote);
    },

    getById: (id) => fetchQuote(pool, id),

    async create(draft: QuoteDraft) {
      return withTransaction(pool, async (client) => {
        const { rows } = await client.query<{ n: number }>(`SELECT nextval('quote_number_seq')::int AS n`);
        const sequence = rows[0].n;
        const now = new Date().toISOString();
        const quote: Quote = {
          ...draft,
          id: randomUUID(),
          sequence,
          code: formatQuoteCode(sequence),
          statusHistory: draft.statusHistory ?? [{ status: draft.status, at: now }],
          createdAt: now,
          updatedAt: now,
        };
        await insertQuote(client, quote);
        return (await fetchQuote(client, quote.id))!;
      });
    },

    async update(id, patch) {
      return withTransaction(pool, async (client) => {
        const current = await fetchQuote(client, id);
        if (!current) throw new NotFoundError(`Orçamento ${id} não encontrado.`);
        const next: Quote = { ...current, ...patch, id, sequence: current.sequence, code: current.code };
        await client.query(
          `UPDATE quotes SET status=$2, client_name=$3, client_phone=$4, project_name=$5, notes=$6, input=$7,
                  result=$8, settings_snapshot=$9, materials_snapshot=$10, source=$11, updated_at=now()
            WHERE id=$1`,
          [
            id,
            next.status,
            next.client.name,
            next.client.phone,
            next.projectName,
            next.notes,
            JSON.stringify(next.input),
            JSON.stringify(next.result),
            JSON.stringify(next.settingsSnapshot),
            JSON.stringify(next.materialsSnapshot),
            next.source,
          ],
        );
        if (patch.statusHistory) await replaceHistory(client, id, patch.statusHistory);
        return (await fetchQuote(client, id))!;
      });
    },

    async changeStatus(id, status, note) {
      return withTransaction(pool, async (client) => {
        const { rowCount } = await client.query('UPDATE quotes SET status=$2, updated_at=now() WHERE id=$1', [
          id,
          status,
        ]);
        if (!rowCount) throw new NotFoundError(`Orçamento ${id} não encontrado.`);
        await client.query('INSERT INTO quote_status_history (quote_id, status, note) VALUES ($1,$2,$3)', [
          id,
          status,
          note ?? null,
        ]);
        return (await fetchQuote(client, id))!;
      });
    },

    async remove(id) {
      await pool.query('DELETE FROM quotes WHERE id = $1', [id]);
    },
  };

  return { materials, settings, quotes };
}

/* ------------------------------------------------------------------ */
/* Dados iniciais                                                      */
/* ------------------------------------------------------------------ */

export interface SeedOptions {
  /** Inclui os 2 orçamentos de exemplo (útil em desenvolvimento/demonstração). */
  exampleQuotes: boolean;
}

async function writeSeed(db: Queryable, options: SeedOptions): Promise<void> {
  for (const m of SEED_MATERIALS) await insertMaterial(db, m);
  await db.query(`INSERT INTO settings (id, machine, financial, updated_at) VALUES ('default', $1, $2, $3)`, [
    JSON.stringify(SEED_SETTINGS.machine),
    JSON.stringify(SEED_SETTINGS.financial),
    SEED_SETTINGS.updatedAt,
  ]);
  const quotes = options.exampleQuotes ? buildSeedQuotes() : [];
  for (const q of quotes) await insertQuote(db, q);
  // Próximo orçamento continua a numeração depois dos exemplos.
  await db.query(`SELECT setval('quote_number_seq', $1, $2)`, [Math.max(quotes.length, 1), quotes.length > 0]);
  await db.query(
    `INSERT INTO app_meta (key, value) VALUES ('seeded_at', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [new Date().toISOString()],
  );
}

/** Popula o banco apenas na primeira inicialização (quando ainda não houve seed). */
export async function seedIfEmpty(pool: Pool, options: SeedOptions): Promise<boolean> {
  return withTransaction(pool, async (client) => {
    await client.query('LOCK TABLE app_meta IN EXCLUSIVE MODE');
    const { rowCount } = await client.query(`SELECT 1 FROM app_meta WHERE key = 'seeded_at'`);
    if (rowCount) return false;
    await writeSeed(client, options);
    return true;
  });
}

/** Apaga TODOS os dados e recria os dados iniciais. */
export async function resetToSeed(pool: Pool, options: SeedOptions): Promise<void> {
  await withTransaction(pool, async (client) => {
    await client.query('TRUNCATE quote_status_history, quotes, materials, settings, app_meta RESTART IDENTITY');
    await writeSeed(client, options);
  });
}
