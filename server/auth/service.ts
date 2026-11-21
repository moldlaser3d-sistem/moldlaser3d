/**
 * Regras de acesso do SIGMOL: login, sessões, troca e recuperação de senha,
 * cadastro de usuários e trilha de auditoria.
 */
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  EMAIL_PATTERN,
  isValidMobile,
  normalizePhone,
  USERNAME_PATTERN,
  type AuditEntry,
  type PublicUser,
  type RecoveryChannel,
  type UserRole,
} from '../../src/domain/auth';
import { type Pool, type Queryable, withTransaction } from '../db/pool';
import type { RecoveryNotifier } from './notifier';
import { checkPasswordPolicy, getDummyHash, hashPassword, PASSWORD_MAX_LENGTH, verifyPassword } from './passwords';

/* ----------------------------- Parâmetros ----------------------------- */

/** Tentativas erradas seguidas antes de bloquear a conta. */
export const MAX_FAILED_ATTEMPTS = 5;
/** Tempo de bloqueio da conta (cresce a cada novo bloqueio, até 24 h). */
const LOCK_BASE_MINUTES = 15;
/** Sessão expira após este tempo sem uso... */
const SESSION_IDLE_MS = 4 * 60 * 60 * 1000;
/** ...e, em qualquer caso, após este tempo desde o login. */
const SESSION_MAX_MS = 12 * 60 * 60 * 1000;
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const RESET_CODE_MAX_ATTEMPTS = 5;

export const INITIAL_PASSWORD = '12345678';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

/* ------------------------------- Linhas ------------------------------- */

interface UserRow {
  id: string;
  username: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  active: boolean;
  password_hash: string;
  must_change_password: boolean;
  password_changed_at: Date | null;
  failed_attempts: number;
  locked_until: Date | null;
  last_login_at: Date | null;
  created_at: Date;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export function toPublicUser(r: UserRow): PublicUser {
  return {
    id: r.id,
    username: r.username,
    fullName: r.full_name,
    email: r.email,
    phone: r.phone,
    role: r.role,
    active: r.active,
    mustChangePassword: r.must_change_password,
    lockedUntil: r.locked_until && r.locked_until.getTime() > Date.now() ? r.locked_until.toISOString() : null,
    lastLoginAt: iso(r.last_login_at),
    passwordChangedAt: iso(r.password_changed_at),
    createdAt: r.created_at.toISOString(),
  };
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/* ---------------------------- Validações ------------------------------ */

function cleanEmail(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') throw new HttpError(400, 'E-mail inválido.');
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) throw new HttpError(400, 'E-mail inválido.');
  return email;
}

function cleanPhone(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') throw new HttpError(400, 'Celular inválido.');
  const digits = normalizePhone(value);
  if (!isValidMobile(digits)) throw new HttpError(400, 'Celular inválido. Use DDD + número com 9 dígitos.');
  return digits;
}

function cleanName(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, 120);
}

function cleanUsername(value: unknown): string {
  const username = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (username.length < 3 || username.length > 40 || !USERNAME_PATTERN.test(username)) {
    throw new HttpError(400, 'Usuário inválido. Use letras minúsculas e números, separados por ponto (ex.: nome.sobrenome).');
  }
  return username;
}

function assertPassword(password: unknown, username: string): string {
  if (typeof password !== 'string') throw new HttpError(400, 'Informe a senha.');
  const problem = checkPasswordPolicy(password, username);
  if (problem) throw new HttpError(400, problem);
  return password;
}

/* --------------------------- Usuários iniciais ------------------------- */

const INITIAL_USERS: Array<{ username: string; fullName: string; role: UserRole; email?: string; phone?: string }> = [
  {
    username: 'claudio.sousa',
    fullName: 'Claudio Sousa',
    role: 'admin',
    email: 'claudio31magalhaes@gmail.com',
    phone: '82993415158',
  },
  { username: 'talles.tavares', fullName: 'Talles Tavares', role: 'padrao' },
  { username: 'vanessa.lima', fullName: 'Vanessa Lima', role: 'padrao' },
];

/** Cria as contas iniciais (só quando ainda não existe nenhum usuário). */
export async function seedUsers(pool: Pool): Promise<boolean> {
  return withTransaction(pool, async (client) => {
    await client.query('LOCK TABLE users IN EXCLUSIVE MODE');
    const { rowCount } = await client.query('SELECT 1 FROM users LIMIT 1');
    if (rowCount) return false;
    for (const u of INITIAL_USERS) {
      const id = randomUUID();
      await client.query(
        `INSERT INTO users (id, username, full_name, email, phone, role, password_hash, must_change_password)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
        [id, u.username, u.fullName, u.email ?? null, u.phone ?? null, u.role, await hashPassword(INITIAL_PASSWORD)],
      );
      await insertAudit(client, {
        userId: null,
        username: 'sistema',
        action: 'usuario.criado',
        entity: 'usuario',
        entityId: id,
        details: { username: u.username, role: u.role, origem: 'instalação' },
      });
    }
    return true;
  });
}

/* ------------------------------ Auditoria ------------------------------ */

export interface AuditInput {
  userId: string | null;
  username: string | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  success?: boolean;
  details?: Record<string, unknown> | null;
  meta?: RequestMeta;
}

async function insertAudit(db: Queryable, a: AuditInput): Promise<void> {
  await db.query(
    `INSERT INTO audit_log (user_id, username, action, entity, entity_id, success, details, ip, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      a.userId,
      a.username,
      a.action,
      a.entity ?? null,
      a.entityId ?? null,
      a.success ?? true,
      a.details ? JSON.stringify(a.details) : null,
      a.meta?.ip ?? null,
      a.meta?.userAgent?.slice(0, 300) ?? null,
    ],
  );
}

interface AuditRow {
  id: number;
  at: Date;
  user_id: string | null;
  username: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  success: boolean;
  details: Record<string, unknown> | null;
  ip: string | null;
  user_agent: string | null;
}

export interface AuditFilter {
  userId?: string;
  action?: string;
  from?: string;
  to?: string;
  beforeId?: number;
  limit?: number;
}

/* ------------------------------- Serviço ------------------------------- */

export interface Session {
  user: PublicUser;
  tokenHash: string;
}

export class AuthService {
  constructor(
    private readonly pool: Pool,
    private readonly notifier: RecoveryNotifier,
  ) {}

  audit(entry: AuditInput): Promise<void> {
    return insertAudit(this.pool, entry).catch((err) => console.error('[auditoria] falha ao gravar:', err));
  }

  recoveryChannels(): RecoveryChannel[] {
    return this.notifier.channels();
  }

  private async findByUsername(db: Queryable, username: string): Promise<UserRow | undefined> {
    const { rows } = await db.query<UserRow>('SELECT * FROM users WHERE username = $1', [username]);
    return rows[0];
  }

  private async findById(db: Queryable, id: string): Promise<UserRow | undefined> {
    const { rows } = await db.query<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
    return rows[0];
  }

  /* ------------------------------- Login ------------------------------- */

  async login(rawUsername: unknown, rawPassword: unknown, meta: RequestMeta): Promise<{ user: PublicUser; token: string }> {
    const username = typeof rawUsername === 'string' ? rawUsername.trim().toLowerCase().slice(0, 60) : '';
    const password = typeof rawPassword === 'string' ? rawPassword.slice(0, PASSWORD_MAX_LENGTH + 1) : '';
    const invalid = new HttpError(401, 'Usuário ou senha inválidos.');
    if (!username || !password) throw invalid;

    const row = await this.findByUsername(this.pool, username);
    if (!row) {
      await verifyPassword(password, await getDummyHash()); // mesmo tempo de resposta
      await this.audit({ userId: null, username, action: 'auth.login_falhou', success: false, details: { motivo: 'usuário inexistente' }, meta });
      throw invalid;
    }

    if (row.locked_until && row.locked_until.getTime() > Date.now()) {
      await this.audit({ userId: row.id, username, action: 'auth.login_falhou', success: false, details: { motivo: 'conta bloqueada' }, meta });
      throw lockedError(row.locked_until);
    }

    const ok = await verifyPassword(password, row.password_hash);
    if (!ok || !row.active) {
      if (!ok) {
        const attempts = row.failed_attempts + 1;
        const lockCount = Math.floor(attempts / MAX_FAILED_ATTEMPTS);
        const lockedUntil =
          attempts % MAX_FAILED_ATTEMPTS === 0
            ? new Date(Date.now() + Math.min(LOCK_BASE_MINUTES * 2 ** (lockCount - 1), 24 * 60) * 60_000)
            : null;
        await this.pool.query(
          'UPDATE users SET failed_attempts = $2, locked_until = COALESCE($3, locked_until) WHERE id = $1',
          [row.id, attempts, lockedUntil],
        );
        await this.audit({
          userId: row.id,
          username,
          action: 'auth.login_falhou',
          success: false,
          details: { motivo: 'senha incorreta', tentativas: attempts, bloqueadaAte: iso(lockedUntil) },
          meta,
        });
        if (lockedUntil) throw lockedError(lockedUntil);
        throw invalid;
      }
      await this.audit({ userId: row.id, username, action: 'auth.login_falhou', success: false, details: { motivo: 'conta inativa' }, meta });
      throw new HttpError(403, 'Esta conta está desativada. Procure o administrador do sistema.');
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = sha256(token);
    const updated = await withTransaction(this.pool, async (client) => {
      await client.query(
        `INSERT INTO user_sessions (token_hash, user_id, expires_at, ip, user_agent)
         VALUES ($1, $2, $3, $4, $5)`,
        [tokenHash, row.id, new Date(Date.now() + SESSION_MAX_MS), meta.ip, meta.userAgent?.slice(0, 300) ?? null],
      );
      // Limpa sessões vencidas de todo mundo (manutenção barata).
      await client.query(`DELETE FROM user_sessions WHERE expires_at < now() OR last_seen_at < $1`, [
        new Date(Date.now() - SESSION_IDLE_MS),
      ]);
      const { rows } = await client.query<UserRow>(
        `UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = now() WHERE id = $1 RETURNING *`,
        [row.id],
      );
      await insertAudit(client, {
        userId: row.id,
        username,
        action: 'auth.login',
        details: row.must_change_password ? { primeiroAcesso: true } : null,
        meta,
      });
      return rows[0];
    });
    return { user: toPublicUser(updated), token };
  }

  /** Valida o token do cookie. Renova a validade por inatividade (no máx. 1x por minuto). */
  async getSession(token: string | undefined): Promise<Session | null> {
    if (!token || token.length > 100) return null;
    const tokenHash = sha256(token);
    const { rows } = await this.pool.query<UserRow & { last_seen_at: Date; expires_at: Date }>(
      `SELECT u.*, s.last_seen_at, s.expires_at
         FROM user_sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1`,
      [tokenHash],
    );
    const row = rows[0];
    if (!row) return null;
    const now = Date.now();
    if (!row.active || row.expires_at.getTime() < now || row.last_seen_at.getTime() + SESSION_IDLE_MS < now) {
      await this.pool.query('DELETE FROM user_sessions WHERE token_hash = $1', [tokenHash]);
      if (row.active) {
        await this.audit({ userId: row.id, username: row.username, action: 'auth.sessao_expirada' });
      }
      return null;
    }
    if (now - row.last_seen_at.getTime() > 60_000) {
      await this.pool.query('UPDATE user_sessions SET last_seen_at = now() WHERE token_hash = $1', [tokenHash]);
    }
    return { user: toPublicUser(row), tokenHash };
  }

  async logout(session: Session, meta: RequestMeta): Promise<void> {
    await this.pool.query('DELETE FROM user_sessions WHERE token_hash = $1', [session.tokenHash]);
    await this.audit({ userId: session.user.id, username: session.user.username, action: 'auth.logout', meta });
  }

  /* --------------------------- Própria conta --------------------------- */

  /**
   * Troca de senha (obrigatória no primeiro acesso). No primeiro acesso também
   * exige pelo menos um contato de recuperação (e-mail ou WhatsApp).
   */
  async changePassword(session: Session, body: Record<string, unknown>, meta: RequestMeta): Promise<PublicUser> {
    const row = await this.findById(this.pool, session.user.id);
    if (!row) throw new HttpError(401, 'Sessão inválida.');
    const current = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    if (!(await verifyPassword(current, row.password_hash))) {
      await this.audit({ userId: row.id, username: row.username, action: 'auth.senha_alterada', success: false, details: { motivo: 'senha atual incorreta' }, meta });
      throw new HttpError(400, 'A senha atual está incorreta.');
    }
    const next = assertPassword(body.newPassword, row.username);
    if (next === current || (await verifyPassword(next, row.password_hash))) {
      throw new HttpError(400, 'A nova senha precisa ser diferente da atual.');
    }
    if (next === INITIAL_PASSWORD) throw new HttpError(400, 'Não use a senha inicial do sistema.');

    let email = row.email;
    let phone = row.phone;
    if ('email' in body) email = cleanEmail(body.email);
    if ('phone' in body) phone = cleanPhone(body.phone);
    if (!email && !phone) {
      throw new HttpError(400, 'Cadastre um e-mail ou um celular (WhatsApp) para recuperar a senha se esquecê-la.');
    }

    const hash = await hashPassword(next);
    return withTransaction(this.pool, async (client) => {
      const { rows } = await client.query<UserRow>(
        `UPDATE users SET password_hash = $2, must_change_password = false, password_changed_at = now(),
                email = $3, phone = $4, updated_at = now()
          WHERE id = $1 RETURNING *`,
        [row.id, hash, email, phone],
      );
      // Derruba as outras sessões abertas desta conta.
      await client.query('DELETE FROM user_sessions WHERE user_id = $1 AND token_hash <> $2', [row.id, session.tokenHash]);
      await insertAudit(client, {
        userId: row.id,
        username: row.username,
        action: 'auth.senha_alterada',
        details: {
          primeiroAcesso: row.must_change_password,
          ...(email !== row.email || phone !== row.phone ? { contatosAlterados: true } : {}),
        },
        meta,
      });
      return toPublicUser(rows[0]);
    });
  }

  /** Atualiza e-mail/celular de recuperação. Pede a senha atual para confirmar. */
  async updateContacts(session: Session, body: Record<string, unknown>, meta: RequestMeta): Promise<PublicUser> {
    const row = await this.findById(this.pool, session.user.id);
    if (!row) throw new HttpError(401, 'Sessão inválida.');
    const password = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    if (!(await verifyPassword(password, row.password_hash))) throw new HttpError(400, 'Senha atual incorreta.');
    const email = cleanEmail(body.email);
    const phone = cleanPhone(body.phone);
    if (!email && !phone) throw new HttpError(400, 'Mantenha pelo menos um contato de recuperação.');
    const { rows } = await this.pool.query<UserRow>(
      'UPDATE users SET email = $2, phone = $3, updated_at = now() WHERE id = $1 RETURNING *',
      [row.id, email, phone],
    );
    await this.audit({
      userId: row.id,
      username: row.username,
      action: 'auth.contatos_alterados',
      details: { email: maskEmail(email), celular: maskPhone(phone) },
      meta,
    });
    return toPublicUser(rows[0]);
  }

  /* ------------------------ Recuperação de senha ----------------------- */

  /**
   * Envia um código de 6 dígitos para o contato cadastrado. A resposta é sempre a
   * mesma, exista ou não o usuário, para não revelar quem tem conta no sistema.
   */
  async requestRecovery(rawUsername: unknown, rawChannel: unknown, meta: RequestMeta): Promise<void> {
    const username = typeof rawUsername === 'string' ? rawUsername.trim().toLowerCase().slice(0, 60) : '';
    const channel = rawChannel === 'email' || rawChannel === 'whatsapp' ? rawChannel : null;
    if (!username || !channel) throw new HttpError(400, 'Informe o usuário e por onde quer receber o código.');
    if (!this.notifier.channels().includes(channel)) throw new HttpError(400, 'Este canal de recuperação não está disponível.');

    const row = await this.findByUsername(this.pool, username);
    const to = row ? (channel === 'email' ? row.email : row.phone) : null;
    if (!row || !row.active || !to) {
      await this.audit({
        userId: row?.id ?? null,
        username,
        action: 'auth.recuperacao_solicitada',
        success: false,
        details: { canal: channel, motivo: !row ? 'usuário inexistente' : !row.active ? 'conta inativa' : 'sem contato cadastrado' },
        meta,
      });
      return;
    }

    // No máximo 3 códigos por hora para a mesma conta.
    const { rows: recent } = await this.pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM password_resets WHERE user_id = $1 AND created_at > now() - interval '1 hour'`,
      [row.id],
    );
    if (recent[0].n >= 3) {
      await this.audit({ userId: row.id, username, action: 'auth.recuperacao_solicitada', success: false, details: { canal: channel, motivo: 'limite por hora' }, meta });
      return;
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await withTransaction(this.pool, async (client) => {
      await client.query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [row.id]);
      await client.query(
        `INSERT INTO password_resets (user_id, channel, code_hash, expires_at, ip) VALUES ($1, $2, $3, $4, $5)`,
        [row.id, channel, sha256(`${row.id}:${code}`), new Date(Date.now() + RESET_CODE_TTL_MS), meta.ip],
      );
    });
    try {
      await this.notifier.send(channel, to, code, row.full_name);
      await this.audit({
        userId: row.id,
        username,
        action: 'auth.recuperacao_solicitada',
        details: { canal: channel, destino: channel === 'email' ? maskEmail(to) : maskPhone(to) },
        meta,
      });
    } catch (err) {
      console.error(`[recuperação] falha ao enviar por ${channel}:`, err instanceof Error ? err.message : err);
      await this.audit({ userId: row.id, username, action: 'auth.recuperacao_solicitada', success: false, details: { canal: channel, motivo: 'falha no envio' }, meta });
      throw new HttpError(502, 'Não foi possível enviar o código agora. Tente o outro canal ou procure o administrador.');
    }
  }

  async confirmRecovery(body: Record<string, unknown>, meta: RequestMeta): Promise<void> {
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase().slice(0, 60) : '';
    const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
    const invalid = new HttpError(400, 'Código inválido ou expirado. Peça um novo código.');
    if (!username || code.length !== 6) throw invalid;

    const row = await this.findByUsername(this.pool, username);
    if (!row || !row.active) {
      await this.audit({ userId: null, username, action: 'auth.recuperacao_falhou', success: false, meta });
      throw invalid;
    }
    const newPassword = assertPassword(body.newPassword, row.username);
    if (newPassword === INITIAL_PASSWORD) throw new HttpError(400, 'Não use a senha inicial do sistema.');

    const { rows } = await this.pool.query<{ id: number; code_hash: string; attempts: number }>(
      `SELECT id, code_hash, attempts FROM password_resets
        WHERE user_id = $1 AND used_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC LIMIT 1`,
      [row.id],
    );
    const pending = rows[0];
    if (!pending || pending.attempts >= RESET_CODE_MAX_ATTEMPTS) {
      await this.audit({ userId: row.id, username, action: 'auth.recuperacao_falhou', success: false, details: { motivo: 'sem código válido' }, meta });
      throw invalid;
    }
    const expected = Buffer.from(pending.code_hash, 'hex');
    const given = Buffer.from(sha256(`${row.id}:${code}`), 'hex');
    if (!timingSafeEqual(expected, given)) {
      await this.pool.query('UPDATE password_resets SET attempts = attempts + 1 WHERE id = $1', [pending.id]);
      await this.audit({ userId: row.id, username, action: 'auth.recuperacao_falhou', success: false, details: { tentativa: pending.attempts + 1 }, meta });
      throw invalid;
    }

    const hash = await hashPassword(newPassword);
    await withTransaction(this.pool, async (client) => {
      await client.query('UPDATE password_resets SET used_at = now() WHERE id = $1', [pending.id]);
      await client.query(
        `UPDATE users SET password_hash = $2, must_change_password = false, password_changed_at = now(),
                failed_attempts = 0, locked_until = NULL, updated_at = now()
          WHERE id = $1`,
        [row.id, hash],
      );
      await client.query('DELETE FROM user_sessions WHERE user_id = $1', [row.id]);
      await insertAudit(client, { userId: row.id, username, action: 'auth.recuperacao_concluida', meta });
    });
  }

  /* --------------------------- Administração --------------------------- */

  async listUsers(): Promise<PublicUser[]> {
    const { rows } = await this.pool.query<UserRow>('SELECT * FROM users ORDER BY active DESC, full_name, username');
    return rows.map(toPublicUser);
  }

  async createUser(admin: Session, body: Record<string, unknown>, meta: RequestMeta): Promise<PublicUser> {
    const username = cleanUsername(body.username);
    const fullName = cleanName(body.fullName);
    if (!fullName) throw new HttpError(400, 'Informe o nome completo.');
    const role: UserRole = body.role === 'admin' ? 'admin' : 'padrao';
    const email = cleanEmail(body.email);
    const phone = cleanPhone(body.phone);
    if (typeof body.temporaryPassword !== 'string' || body.temporaryPassword.length < 8) {
      throw new HttpError(400, 'A senha inicial precisa ter pelo menos 8 caracteres.');
    }
    if (await this.findByUsername(this.pool, username)) throw new HttpError(409, 'Já existe um usuário com esse nome.');
    const id = randomUUID();
    const hash = await hashPassword(body.temporaryPassword);
    const { rows } = await this.pool.query<UserRow>(
      `INSERT INTO users (id, username, full_name, email, phone, role, password_hash, must_change_password, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8) RETURNING *`,
      [id, username, fullName, email, phone, role, hash, admin.user.id],
    );
    await this.audit({
      userId: admin.user.id,
      username: admin.user.username,
      action: 'usuario.criado',
      entity: 'usuario',
      entityId: id,
      details: { username, fullName, role },
      meta,
    });
    return toPublicUser(rows[0]);
  }

  async updateUser(admin: Session, id: string, body: Record<string, unknown>, meta: RequestMeta): Promise<PublicUser> {
    return withTransaction(this.pool, async (client) => {
      await client.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
      const row = await this.findById(client, id);
      if (!row) throw new HttpError(404, 'Usuário não encontrado.');

      const changes: Record<string, unknown> = {};
      const next = { full_name: row.full_name, email: row.email, phone: row.phone, role: row.role, active: row.active };
      if ('fullName' in body) {
        next.full_name = cleanName(body.fullName);
        if (!next.full_name) throw new HttpError(400, 'Informe o nome completo.');
      }
      if ('email' in body) next.email = cleanEmail(body.email);
      if ('phone' in body) next.phone = cleanPhone(body.phone);
      if ('role' in body) {
        if (body.role !== 'admin' && body.role !== 'padrao') throw new HttpError(400, 'Função inválida.');
        next.role = body.role;
      }
      if ('active' in body) next.active = body.active === true;

      for (const key of Object.keys(next) as Array<keyof typeof next>) {
        if (next[key] !== row[key]) changes[key] = { de: maskIfContact(key, row[key]), para: maskIfContact(key, next[key]) };
      }
      if (!Object.keys(changes).length) return toPublicUser(row);

      if (id === admin.user.id && (next.role !== 'admin' || !next.active)) {
        throw new HttpError(400, 'Você não pode remover o seu próprio acesso de administrador nem desativar a sua conta.');
      }
      if (row.role === 'admin' && row.active && (next.role !== 'admin' || !next.active)) {
        const { rows: admins } = await client.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND active AND id <> $1`,
          [id],
        );
        if (admins[0].n === 0) throw new HttpError(400, 'O sistema precisa ter pelo menos um administrador ativo.');
      }

      const { rows } = await client.query<UserRow>(
        `UPDATE users SET full_name = $2, email = $3, phone = $4, role = $5, active = $6, updated_at = now()
          WHERE id = $1 RETURNING *`,
        [id, next.full_name, next.email, next.phone, next.role, next.active],
      );
      // Mudou a função ou desativou: a pessoa precisa entrar de novo.
      if (next.role !== row.role || !next.active) await client.query('DELETE FROM user_sessions WHERE user_id = $1', [id]);
      await insertAudit(client, {
        userId: admin.user.id,
        username: admin.user.username,
        action: 'usuario.alterado',
        entity: 'usuario',
        entityId: id,
        details: { username: row.username, alteracoes: changes },
        meta,
      });
      return toPublicUser(rows[0]);
    });
  }

  /** Define uma senha temporária; a pessoa terá de trocá-la ao entrar. */
  async resetPassword(admin: Session, id: string, body: Record<string, unknown>, meta: RequestMeta): Promise<PublicUser> {
    const row = await this.findById(this.pool, id);
    if (!row) throw new HttpError(404, 'Usuário não encontrado.');
    if (typeof body.temporaryPassword !== 'string' || body.temporaryPassword.length < 8 || body.temporaryPassword.length > PASSWORD_MAX_LENGTH) {
      throw new HttpError(400, 'A senha temporária precisa ter pelo menos 8 caracteres.');
    }
    const hash = await hashPassword(body.temporaryPassword);
    return withTransaction(this.pool, async (client) => {
      const { rows } = await client.query<UserRow>(
        `UPDATE users SET password_hash = $2, must_change_password = true, failed_attempts = 0, locked_until = NULL,
                updated_at = now()
          WHERE id = $1 RETURNING *`,
        [id, hash],
      );
      await client.query('DELETE FROM user_sessions WHERE user_id = $1', [id]);
      await insertAudit(client, {
        userId: admin.user.id,
        username: admin.user.username,
        action: 'usuario.senha_redefinida',
        entity: 'usuario',
        entityId: id,
        details: { username: row.username },
        meta,
      });
      return toPublicUser(rows[0]);
    });
  }

  async unlockUser(admin: Session, id: string, meta: RequestMeta): Promise<PublicUser> {
    const { rows } = await this.pool.query<UserRow>(
      'UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1 RETURNING *',
      [id],
    );
    if (!rows[0]) throw new HttpError(404, 'Usuário não encontrado.');
    await this.audit({
      userId: admin.user.id,
      username: admin.user.username,
      action: 'usuario.desbloqueado',
      entity: 'usuario',
      entityId: id,
      details: { username: rows[0].username },
      meta,
    });
    return toPublicUser(rows[0]);
  }

  async revokeSessions(admin: Session, id: string, meta: RequestMeta): Promise<number> {
    const row = await this.findById(this.pool, id);
    if (!row) throw new HttpError(404, 'Usuário não encontrado.');
    const { rowCount } = await this.pool.query('DELETE FROM user_sessions WHERE user_id = $1 AND token_hash <> $2', [
      id,
      admin.tokenHash,
    ]);
    await this.audit({
      userId: admin.user.id,
      username: admin.user.username,
      action: 'usuario.sessoes_encerradas',
      entity: 'usuario',
      entityId: id,
      details: { username: row.username, sessoes: rowCount ?? 0 },
      meta,
    });
    return rowCount ?? 0;
  }

  async listAudit(filter: AuditFilter): Promise<AuditEntry[]> {
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (filter.userId) add('user_id = ?', filter.userId);
    if (filter.action) add('action LIKE ?', `${filter.action.replace(/[%_\\]/g, '')}%`);
    if (filter.from) add('at >= ?', new Date(filter.from));
    if (filter.to) add('at < ?', new Date(filter.to));
    if (filter.beforeId) add('id < ?', filter.beforeId);
    const limit = Math.min(Math.max(filter.limit ?? 100, 1), 500);
    const { rows } = await this.pool.query<AuditRow>(
      `SELECT * FROM audit_log ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY id DESC LIMIT ${limit}`,
      params,
    );
    return rows.map((r) => ({
      id: r.id,
      at: r.at.toISOString(),
      userId: r.user_id,
      username: r.username,
      action: r.action,
      entity: r.entity,
      entityId: r.entity_id,
      success: r.success,
      details: r.details,
      ip: r.ip,
      userAgent: r.user_agent,
    }));
  }
}

function lockedError(until: Date): HttpError {
  const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
  return new HttpError(
    423,
    `Conta bloqueada por excesso de tentativas. Tente novamente em ${minutes} min ou peça ao administrador para desbloquear.`,
  );
}

export function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const [user, domain] = email.split('@');
  return `${user.slice(0, 2)}${'*'.repeat(Math.max(user.length - 2, 1))}@${domain}`;
}

export function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  return `(${phone.slice(0, 2)}) *****-${phone.slice(-4)}`;
}

function maskIfContact(key: string, value: unknown): unknown {
  if (key === 'email') return maskEmail(value as string | null);
  if (key === 'phone') return maskPhone(value as string | null);
  return value;
}
