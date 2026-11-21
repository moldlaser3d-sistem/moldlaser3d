/**
 * Migrações versionadas do banco PostgreSQL do SIGMOL.
 *
 * Regras:
 *  - Nunca edite uma migração já aplicada em produção. Para mudar o esquema,
 *    ACRESCENTE uma nova entrada no fim da lista (versão seguinte).
 *  - Cada execução roda dentro de uma transação; se algo falhar, nada é aplicado.
 */
export interface Migration {
  version: number;
  name: string;
  sql: string;
}

const STATUS_LIST = `'pendente', 'aprovado', 'em_producao', 'concluido', 'rejeitado'`;

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'esquema_inicial',
    sql: /* sql */ `
      -- Normaliza texto para busca: minúsculas e sem acentos.
      CREATE OR REPLACE FUNCTION sigmol_normalize(t text) RETURNS text
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fn$
          SELECT translate(lower(coalesce(t, '')),
            'áàâãäåéèêëíìîïóòôõöúùûüçñý',
            'aaaaaaeeeeiiiiooooouuuucny')
        $fn$;

      -- Pares chave/valor internos (ex.: data do seed inicial).
      CREATE TABLE app_meta (
        key   text PRIMARY KEY,
        value text NOT NULL
      );

      -- Matéria-prima (chapas de acrílico, MDF...).
      CREATE TABLE materials (
        id               text PRIMARY KEY,
        name             text NOT NULL,
        type             text NOT NULL CHECK (type IN ('acrilico', 'mdf', 'outros')),
        thickness_mm     numeric(10,3) NOT NULL CHECK (thickness_mm >= 0),
        sheet_width_cm   numeric(10,3) NOT NULL CHECK (sheet_width_cm >= 0),
        sheet_height_cm  numeric(10,3) NOT NULL CHECK (sheet_height_cm >= 0),
        sheet_price      numeric(14,2) NOT NULL CHECK (sheet_price >= 0),
        color            text NOT NULL DEFAULT '#CCCCCC',
        finish           text NOT NULL CHECK (finish IN ('transparente', 'solido', 'espelhado', 'madeira')),
        active           boolean NOT NULL DEFAULT true,
        created_at       timestamptz NOT NULL DEFAULT now(),
        updated_at       timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX materials_active_idx ON materials (active);

      -- Parâmetros da máquina e regras financeiras (linha única 'default').
      CREATE TABLE settings (
        id          text PRIMARY KEY CHECK (id = 'default'),
        machine     jsonb NOT NULL,
        financial   jsonb NOT NULL,
        updated_at  timestamptz NOT NULL DEFAULT now()
      );

      -- Numeração comercial dos orçamentos (ORC-001, ORC-002...).
      CREATE SEQUENCE quote_number_seq START 1;

      CREATE TABLE quotes (
        id                  text PRIMARY KEY,
        sequence            integer NOT NULL UNIQUE,
        code                text NOT NULL UNIQUE,
        status              text NOT NULL CHECK (status IN (${STATUS_LIST})),
        client_name         text NOT NULL DEFAULT '',
        client_phone        text NOT NULL DEFAULT '',
        project_name        text NOT NULL DEFAULT '',
        notes               text NOT NULL DEFAULT '',
        input               jsonb NOT NULL,
        result              jsonb NOT NULL,
        settings_snapshot   jsonb NOT NULL,
        materials_snapshot  jsonb NOT NULL,
        source              text NOT NULL CHECK (source IN ('simulador', 'importacao_json', 'duplicado', 'seed')),
        created_at          timestamptz NOT NULL DEFAULT now(),
        updated_at          timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX quotes_status_idx ON quotes (status);
      CREATE INDEX quotes_created_at_idx ON quotes (created_at DESC);
      CREATE INDEX quotes_client_phone_idx ON quotes (client_phone);

      -- Histórico de mudanças de status de cada orçamento.
      CREATE TABLE quote_status_history (
        id          bigserial PRIMARY KEY,
        quote_id    text NOT NULL REFERENCES quotes (id) ON DELETE CASCADE,
        status      text NOT NULL CHECK (status IN (${STATUS_LIST})),
        changed_at  timestamptz NOT NULL DEFAULT now(),
        note        text
      );
      CREATE INDEX quote_status_history_quote_idx ON quote_status_history (quote_id, changed_at, id);
    `,
  },
];
