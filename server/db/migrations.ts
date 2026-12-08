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
  {
    version: 2,
    name: 'usuarios_sessoes_auditoria',
    sql: /* sql */ `
      -- Contas de acesso ao SIGMOL. A senha nunca é gravada: apenas o hash scrypt.
      CREATE TABLE users (
        id                    text PRIMARY KEY,
        username              text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9]+([._-][a-z0-9]+)*$'),
        full_name             text NOT NULL DEFAULT '',
        email                 text,
        phone                 text,
        role                  text NOT NULL CHECK (role IN ('admin', 'padrao')),
        active                boolean NOT NULL DEFAULT true,
        password_hash         text NOT NULL,
        must_change_password  boolean NOT NULL DEFAULT true,
        password_changed_at   timestamptz,
        failed_attempts       integer NOT NULL DEFAULT 0,
        locked_until          timestamptz,
        last_login_at         timestamptz,
        created_by            text REFERENCES users (id) ON DELETE SET NULL,
        created_at            timestamptz NOT NULL DEFAULT now(),
        updated_at            timestamptz NOT NULL DEFAULT now()
      );

      -- Sessões abertas. Guardamos só o SHA-256 do token do cookie.
      CREATE TABLE user_sessions (
        token_hash    text PRIMARY KEY,
        user_id       text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at    timestamptz NOT NULL DEFAULT now(),
        last_seen_at  timestamptz NOT NULL DEFAULT now(),
        expires_at    timestamptz NOT NULL,
        ip            text,
        user_agent    text
      );
      CREATE INDEX user_sessions_user_idx ON user_sessions (user_id);

      -- Códigos de recuperação de senha (e-mail / WhatsApp). Só o hash do código.
      CREATE TABLE password_resets (
        id          bigserial PRIMARY KEY,
        user_id     text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        channel     text NOT NULL CHECK (channel IN ('email', 'whatsapp')),
        code_hash   text NOT NULL,
        attempts    integer NOT NULL DEFAULT 0,
        created_at  timestamptz NOT NULL DEFAULT now(),
        expires_at  timestamptz NOT NULL,
        used_at     timestamptz,
        ip          text
      );
      CREATE INDEX password_resets_user_idx ON password_resets (user_id, created_at DESC);

      -- Trilha de auditoria: quem fez o quê, quando e de onde.
      CREATE TABLE audit_log (
        id          bigserial PRIMARY KEY,
        at          timestamptz NOT NULL DEFAULT now(),
        user_id     text REFERENCES users (id) ON DELETE SET NULL,
        username    text,
        action      text NOT NULL,
        entity      text,
        entity_id   text,
        success     boolean NOT NULL DEFAULT true,
        details     jsonb,
        ip          text,
        user_agent  text
      );
      CREATE INDEX audit_log_at_idx ON audit_log (at DESC, id DESC);
      CREATE INDEX audit_log_user_idx ON audit_log (user_id, at DESC);
      CREATE INDEX audit_log_action_idx ON audit_log (action, at DESC);

      -- A auditoria é somente-inclusão: o próprio banco recusa alterar ou apagar registros.
      CREATE OR REPLACE FUNCTION sigmol_audit_append_only() RETURNS trigger
        LANGUAGE plpgsql AS $fn$
          BEGIN
            RAISE EXCEPTION 'audit_log é somente-inclusão (% bloqueado)', TG_OP;
          END
        $fn$;
      CREATE TRIGGER audit_log_no_update BEFORE UPDATE OR DELETE ON audit_log
        FOR EACH ROW EXECUTE FUNCTION sigmol_audit_append_only();
      CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log
        FOR EACH STATEMENT EXECUTE FUNCTION sigmol_audit_append_only();
    `,
  },
  {
    version: 3,
    name: 'materiais_quantidade_filamento_cor',
    sql: /* sql */ `
      -- Quantidade em estoque do mesmo modelo, peso (filamento 3D) e nome da cor.
      ALTER TABLE materials
        ADD COLUMN quantity    integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
        ADD COLUMN weight_g    numeric(10,2) NOT NULL DEFAULT 0 CHECK (weight_g >= 0),
        ADD COLUMN color_name  text NOT NULL DEFAULT '';

      -- Novo tipo: filamento para impressora 3D (calculado por peso).
      ALTER TABLE materials DROP CONSTRAINT IF EXISTS materials_type_check;
      ALTER TABLE materials ADD CONSTRAINT materials_type_check
        CHECK (type IN ('acrilico', 'mdf', 'outros', 'filamento'));

      -- Preenche o nome da cor dos materiais já cadastrados: primeiro pelo nome, depois pela cor.
      UPDATE materials SET color_name = CASE
          WHEN sigmol_normalize(name) LIKE '%dourad%' AND finish = 'espelhado' THEN 'Dourado espelhado'
          WHEN sigmol_normalize(name) LIKE '%dourad%' THEN 'Dourado fosco'
          WHEN sigmol_normalize(name) LIKE '%prata%'  THEN 'Prata espelhado'
          WHEN sigmol_normalize(name) LIKE '%rose%'   THEN 'Rosé gold espelhado'
          WHEN sigmol_normalize(name) LIKE '%cristal%' OR sigmol_normalize(name) LIKE '%transparente%' THEN 'Cristal'
          WHEN sigmol_normalize(name) LIKE '%leitoso%' THEN 'Branco leitoso'
          WHEN sigmol_normalize(name) LIKE '%branco%' THEN 'Branco'
          WHEN sigmol_normalize(name) LIKE '%preto%'  THEN 'Preto'
          WHEN sigmol_normalize(name) LIKE '%fume%'   THEN 'Fumê'
          WHEN sigmol_normalize(name) LIKE '%cru%'    THEN 'Cru'
          WHEN upper(color) = '#BFE9F5' THEN 'Cristal'
          WHEN upper(color) = '#111827' THEN 'Preto'
          WHEN upper(color) IN ('#F8FAFC', '#FFFFFF') THEN 'Branco'
          WHEN upper(color) = '#F1F5F9' THEN 'Branco leitoso'
          WHEN upper(color) = '#E60067' THEN 'Pink'
          WHEN upper(color) = '#F77F00' THEN 'Laranja'
          WHEN upper(color) = '#FACC15' THEN 'Amarelo'
          WHEN upper(color) = '#22C55E' THEN 'Verde'
          WHEN upper(color) = '#D4AF37' THEN 'Dourado espelhado'
          WHEN upper(color) = '#C0C0C0' THEN 'Prata espelhado'
          WHEN upper(color) = '#B9875A' THEN 'Cru'
          WHEN upper(color) = '#7C3AED' THEN 'Roxo'
          ELSE ''
        END
      WHERE color_name = '';
    `,
  },
];
