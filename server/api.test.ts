/**
 * Testes de integração da API contra um PostgreSQL real (PGlite embutido),
 * usando o mesmo driver `pg`, as mesmas migrações e o mesmo seed da produção.
 */
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuditEntry, PublicUser } from '../src/domain/auth';
import type { Material, Quote, SystemSettings } from '../src/domain/types';
import { createNotifier, type RecoveryNotifier } from './auth/notifier';
import { AuthService, seedUsers } from './auth/service';
import { runMigrations } from './db/migrate';
import { createPool, type Pool } from './db/pool';
import { createPgRepositories, resetToSeed, seedIfEmpty } from './db/repositories';
import { createApp } from './http/app';
import { ChangeHub } from './http/events';

let pglite: PGlite;
let socket: PGLiteSocketServer;
let pool: Pool;
let server: Server;
let base: string;
/** Códigos de recuperação "enviados" (canal falso dos testes). */
const sentCodes: Array<{ channel: string; to: string; code: string }> = [];

/** Um "navegador": guarda o cookie de sessão entre as chamadas. */
function browser() {
  let cookie = '';
  return async function call<T>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = { 'X-Sigmol-Requisicao': '1' },
  ): Promise<{ status: number; data: T; setCookie: string | null }> {
    const res = await fetch(`${base}/api${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0];
      cookie = pair.endsWith('=') ? '' : pair;
    }
    const text = await res.text();
    return { status: res.status, data: (text ? JSON.parse(text) : undefined) as T, setCookie };
  };
}

const call = browser();
const NEW_ADMIN_PASSWORD = 'Laser#Corte2026';

beforeAll(async () => {
  pglite = await PGlite.create();
  const port = 55000 + Math.floor(Math.random() * 1000);
  socket = new PGLiteSocketServer({ db: pglite, port, host: '127.0.0.1' });
  await socket.start();
  pool = createPool(`postgres://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`, 1);

  expect(await runMigrations(pool)).toEqual([1, 2, 3]);
  expect(await runMigrations(pool)).toEqual([]); // idempotente
  expect(await seedIfEmpty(pool, { exampleQuotes: true })).toBe(true);
  expect(await seedIfEmpty(pool, { exampleQuotes: true })).toBe(false); // só na 1ª vez
  expect(await seedUsers(pool)).toBe(true);
  expect(await seedUsers(pool)).toBe(false);

  // Sem configuração no .env, nenhum canal de recuperação fica disponível.
  expect(createNotifier({}).channels()).toEqual([]);
  const notifier: RecoveryNotifier = {
    channels: () => ['email', 'whatsapp'],
    send: async (channel, to, code) => {
      sentCodes.push({ channel, to, code });
    },
  };

  const app = createApp({
    repositories: createPgRepositories(pool),
    auth: new AuthService(pool, notifier),
    hub: new ChangeHub(),
    staticDir: null,
    allowReset: true,
    reset: () => resetToSeed(pool, { exampleQuotes: true }),
    checkDatabase: async () => {
      await pool.query('SELECT 1');
    },
  });
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  // Primeiro acesso do administrador: entra com a senha inicial e é obrigado a trocá-la.
  const login = await call<{ user: PublicUser }>('POST', '/auth/login', { username: 'claudio.sousa', password: '12345678' });
  expect(login.status).toBe(200);
  expect(login.data.user).toMatchObject({
    role: 'admin',
    mustChangePassword: true,
    email: 'claudio31magalhaes@gmail.com',
    phone: '82993415158',
  });
  expect(login.setCookie).toMatch(/HttpOnly/);
  expect(login.setCookie).toMatch(/SameSite=Strict/);
  expect((await call('GET', '/materials')).status).toBe(403); // bloqueado até trocar a senha
  const changed = await call<{ user: PublicUser }>('POST', '/auth/change-password', {
    currentPassword: '12345678',
    newPassword: NEW_ADMIN_PASSWORD,
  });
  expect(changed.status).toBe(200);
  expect(changed.data.user.mustChangePassword).toBe(false);
}, 60_000);

afterAll(async () => {
  server?.close();
  await pool?.end();
  await socket?.stop();
  await pglite?.close();
});

describe('API SIGMOL + PostgreSQL', () => {
  it('responde o health check', async () => {
    const { status, data } = await browser()<{ ok: boolean; resetEnabled: boolean }>('GET', '/health');
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: true, resetEnabled: true });
  });

  it('lista os materiais do seed com números (não strings)', async () => {
    const { data } = await call<Material[]>('GET', '/materials');
    expect(data).toHaveLength(4);
    const cristal = data.find((m) => m.id === 'mat-acrilico-cristal-3mm')!;
    expect(cristal.sheetPrice).toBe(129.9);
    expect(typeof cristal.thicknessMm).toBe('number');
    expect(cristal.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('cria, edita, inativa e remove material', async () => {
    const created = await call<Material>('POST', '/materials', {
      name: 'Acrílico Espelhado 2mm',
      type: 'acrilico',
      thicknessMm: 2,
      sheetWidthCm: 100,
      sheetHeightCm: 50,
      sheetPrice: 199.5,
      color: '#C0C0C0',
      finish: 'espelhado',
      active: true,
    });
    expect(created.status).toBe(201);
    const id = created.data.id;

    const updated = await call<Material>('PATCH', `/materials/${id}`, { sheetPrice: 210, active: false });
    expect(updated.data).toMatchObject({ sheetPrice: 210, active: false, name: 'Acrílico Espelhado 2mm' });

    expect((await call<Material[]>('GET', '/materials')).data.some((m) => m.id === id)).toBe(false);
    expect((await call<Material[]>('GET', '/materials?includeInactive=1')).data.some((m) => m.id === id)).toBe(true);

    expect((await call('DELETE', `/materials/${id}`)).status).toBe(204);
    expect((await call('GET', `/materials/${id}`)).status).toBe(404);
  });

  it('cadastra filamento por peso e guarda quantidade e nome da cor', async () => {
    const created = await call<Material>('POST', '/materials', {
      name: 'PLA Preto 1kg',
      type: 'filamento',
      thicknessMm: 0,
      sheetWidthCm: 0,
      sheetHeightCm: 0,
      sheetPrice: 109.9,
      quantity: 4,
      weightG: 1000,
      color: '#111827',
      colorName: 'Preto',
      finish: 'solido',
      active: true,
    });
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({ type: 'filamento', quantity: 4, weightG: 1000, colorName: 'Preto' });

    const updated = await call<Material>('PATCH', `/materials/${created.data.id}`, { quantity: 2 });
    expect(updated.data.quantity).toBe(2);

    // Chapas antigas (sem os campos novos) recebem os padrões.
    const legacy = await call<Material>('POST', '/materials', {
      name: 'MDF Cru 6mm', type: 'mdf', thicknessMm: 6, sheetWidthCm: 90, sheetHeightCm: 60,
      sheetPrice: 25, color: '#B9875A', finish: 'madeira', active: true,
    });
    expect(legacy.data).toMatchObject({ quantity: 1, weightG: 0, colorName: '' });

    await call('DELETE', `/materials/${created.data.id}`);
    await call('DELETE', `/materials/${legacy.data.id}`);
  });

  it('rejeita material inválido com 400', async () => {
    const { status } = await call('POST', '/materials', { name: 'X', type: 'vidro' });
    expect(status).toBe(400);
  });

  it('salva configurações da máquina e financeiras', async () => {
    const current = (await call<SystemSettings>('GET', '/settings')).data;
    const machine = { ...current.machine, laborHourlyRate: 55 };
    const saved = await call<SystemSettings>('PUT', '/settings/machine', machine);
    expect(saved.data.machine.laborHourlyRate).toBe(55);
    const financial = { ...current.financial, desiredMarginPercent: 33 };
    const saved2 = await call<SystemSettings>('PUT', '/settings/financial', financial);
    expect(saved2.data.financial.desiredMarginPercent).toBe(33);
    expect(saved2.data.machine.laborHourlyRate).toBe(55);
  });

  it('cria orçamentos com numeração sequencial, filtra, muda status e remove', async () => {
    const seedQuotes = (await call<Quote[]>('GET', '/quotes')).data;
    expect(seedQuotes.map((q) => q.code)).toEqual(['ORC-002', 'ORC-001']);
    const template = seedQuotes[1];

    const draft = {
      client: { name: 'João Conceição', phone: '21999887766' },
      projectName: 'Letreiro Ação de Graças',
      notes: '',
      input: template.input,
      result: template.result,
      settingsSnapshot: template.settingsSnapshot,
      materialsSnapshot: template.materialsSnapshot,
      status: 'pendente',
      source: 'simulador',
    };
    const created = await call<Quote>('POST', '/quotes', draft);
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({ sequence: 3, code: 'ORC-003', status: 'pendente' });
    expect(created.data.statusHistory).toHaveLength(1);
    expect(created.data.result.pricing.finalPrice).toBe(template.result.pricing.finalPrice);
    const id = created.data.id;

    // Busca sem acento e por telefone
    expect((await call<Quote[]>('GET', '/quotes?search=acao%20de%20gracas')).data.map((q) => q.id)).toEqual([id]);
    expect((await call<Quote[]>('GET', '/quotes?search=CONCEICAO')).data.map((q) => q.id)).toEqual([id]);
    expect((await call<Quote[]>('GET', '/quotes?search=99887')).data.map((q) => q.id)).toEqual([id]);
    expect((await call<Quote[]>('GET', '/quotes?status=aprovado')).data.map((q) => q.code)).toEqual(['ORC-001']);
    expect((await call('GET', '/quotes?status=xyz')).status).toBe(400);

    const approved = await call<Quote>('POST', `/quotes/${id}/status`, { status: 'aprovado', note: 'Pago 50%' });
    expect(approved.data.status).toBe('aprovado');
    expect(approved.data.statusHistory.map((h) => h.status)).toEqual(['pendente', 'aprovado']);
    expect(approved.data.statusHistory[1].note).toBe('Pago 50%');

    const edited = await call<Quote>('PATCH', `/quotes/${id}`, { projectName: 'Letreiro v2', notes: 'Urgente' });
    expect(edited.data).toMatchObject({ projectName: 'Letreiro v2', notes: 'Urgente', code: 'ORC-003' });
    expect(edited.data.statusHistory).toHaveLength(2);

    expect((await call('DELETE', `/quotes/${id}`)).status).toBe(204);
    expect((await call('GET', `/quotes/${id}`)).status).toBe(404);

    // Numeração nunca reaproveita códigos
    const next = await call<Quote>('POST', '/quotes', draft);
    expect(next.data.code).toBe('ORC-004');
  });

  it('reset recria os dados iniciais e a numeração', async () => {
    expect((await call('POST', '/admin/reset')).status).toBe(204);
    expect((await call<Quote[]>('GET', '/quotes')).data.map((q) => q.code)).toEqual(['ORC-002', 'ORC-001']);
    expect((await call<Material[]>('GET', '/materials?includeInactive=1')).data).toHaveLength(4);
    const settings = (await call<SystemSettings>('GET', '/settings')).data;
    expect(settings.machine.laborHourlyRate).not.toBe(55);
  });

  it('devolve 404 para rota inexistente', async () => {
    expect((await call('GET', '/nada')).status).toBe(404);
  });
});

describe('Acesso e segurança', () => {
  it('sem login, a API recusa com 401', async () => {
    const anon = browser();
    expect((await anon('GET', '/materials')).status).toBe(401);
    expect((await anon('GET', '/quotes')).status).toBe(401);
    expect((await anon('GET', '/events')).status).toBe(401);
    expect((await anon('POST', '/admin/reset')).status).toBe(401);
  });

  it('recusa requisição sem o cabeçalho anti-CSRF ou de outra origem', async () => {
    expect((await call('POST', '/materials', { name: 'X' }, {})).status).toBe(403);
    const forged = await call('POST', '/materials', { name: 'X' }, {
      'X-Sigmol-Requisicao': '1',
      Origin: 'https://site-malicioso.com',
    });
    expect(forged.status).toBe(403);
  });

  it('senha errada não entra e a mensagem não revela se o usuário existe', async () => {
    const anon = browser();
    const wrong = await anon<{ error: string }>('POST', '/auth/login', { username: 'claudio.sousa', password: 'errada123' });
    const ghost = await anon<{ error: string }>('POST', '/auth/login', { username: 'fulano.nao.existe', password: 'errada123' });
    expect(wrong.status).toBe(401);
    expect(ghost.status).toBe(401);
    expect(wrong.data.error).toBe(ghost.data.error);
  });

  it('bloqueia a conta após 5 senhas erradas', async () => {
    const anon = browser();
    for (let i = 0; i < 4; i++) {
      expect((await anon('POST', '/auth/login', { username: 'vanessa.lima', password: `chute${i}abc` })).status).toBe(401);
    }
    expect((await anon('POST', '/auth/login', { username: 'vanessa.lima', password: 'chute5abc' })).status).toBe(423);
    // Mesmo com a senha certa, continua bloqueada.
    expect((await anon('POST', '/auth/login', { username: 'vanessa.lima', password: '12345678' })).status).toBe(423);

    const users = (await call<PublicUser[]>('GET', '/admin/users')).data;
    const vanessa = users.find((u) => u.username === 'vanessa.lima')!;
    expect(vanessa.lockedUntil).not.toBeNull();
    expect((await call('POST', `/admin/users/${vanessa.id}/unlock`)).status).toBe(200);
    expect((await anon('POST', '/auth/login', { username: 'vanessa.lima', password: '12345678' })).status).toBe(200);
  });

  it('usuário padrão troca a senha no 1º acesso (com contato) e não acessa a administração', async () => {
    const talles = browser();
    expect((await talles('POST', '/auth/login', { username: 'talles.tavares', password: '12345678' })).status).toBe(200);
    const change = (body: Record<string, unknown>) =>
      talles<{ error?: string; user?: PublicUser }>('POST', '/auth/change-password', { currentPassword: '12345678', ...body });
    expect((await change({ newPassword: '1234567', phone: '82999998888' })).status).toBe(400); // curta
    expect((await change({ newPassword: 'somenteletras', phone: '82999998888' })).status).toBe(400); // sem número
    expect((await change({ newPassword: 'talles2026x', phone: '82999998888' })).status).toBe(400); // contém o nome
    expect((await change({ newPassword: 'Acrilico2026' })).status).toBe(400); // sem contato de recuperação
    expect((await change({ newPassword: 'Acrilico2026', phone: '123' })).status).toBe(400); // celular inválido
    const ok = await change({ newPassword: 'Acrilico2026', phone: '(82) 9 9999-8888' });
    expect(ok.status).toBe(200);
    expect(ok.data.user).toMatchObject({ mustChangePassword: false, phone: '82999998888', role: 'padrao' });

    expect((await talles('GET', '/materials')).status).toBe(200);
    expect((await talles('GET', '/admin/users')).status).toBe(403);
    expect((await talles('GET', '/admin/audit')).status).toBe(403);
    expect((await talles('POST', '/admin/reset')).status).toBe(403);
  });

  it('administrador cria usuário, promove a administrador e não pode se rebaixar', async () => {
    const created = await call<PublicUser>('POST', '/admin/users', {
      username: 'novo.usuario',
      fullName: 'Novo Usuário',
      role: 'padrao',
      temporaryPassword: 'Temporaria1',
    });
    expect(created.status).toBe(201);
    expect(created.data.mustChangePassword).toBe(true);
    const dup = await call('POST', '/admin/users', { username: 'novo.usuario', fullName: 'X', temporaryPassword: 'Temporaria1' });
    expect(dup.status).toBe(409);

    const promoted = await call<PublicUser>('PATCH', `/admin/users/${created.data.id}`, { role: 'admin' });
    expect(promoted.data.role).toBe('admin');

    const me = (await call<{ user: PublicUser }>('GET', '/auth/me')).data.user;
    expect((await call('PATCH', `/admin/users/${me.id}`, { role: 'padrao' })).status).toBe(400);
    expect((await call('PATCH', `/admin/users/${me.id}`, { active: false })).status).toBe(400);
  });

  it('recupera a senha com código de 6 dígitos (uso único)', async () => {
    const anon = browser();
    sentCodes.length = 0;
    const ghost = await anon<{ message: string }>('POST', '/auth/recovery/request', { username: 'nao.existe', channel: 'email' });
    const real = await anon<{ message: string }>('POST', '/auth/recovery/request', {
      username: 'claudio.sousa',
      channel: 'whatsapp',
    });
    expect(ghost.status).toBe(200);
    expect(real.data.message).toBe(ghost.data.message); // não revela quem existe
    expect(sentCodes).toHaveLength(1);
    expect(sentCodes[0]).toMatchObject({ channel: 'whatsapp', to: '82993415158' });

    const code = sentCodes[0].code;
    const wrongCode = code === '000000' ? '111111' : '000000';
    const confirm = (c: string, newPassword: string) =>
      anon('POST', '/auth/recovery/confirm', { username: 'claudio.sousa', code: c, newPassword });
    expect((await confirm(wrongCode, 'Recuperada2026')).status).toBe(400);
    expect((await confirm(code, 'Recuperada2026')).status).toBe(200);
    expect((await confirm(code, 'OutraSenha2026')).status).toBe(400); // uso único

    // A recuperação encerra as sessões abertas da conta.
    expect((await call('GET', '/materials')).status).toBe(401);
    expect((await call('POST', '/auth/login', { username: 'claudio.sousa', password: 'Recuperada2026' })).status).toBe(200);
  });

  it('registra tudo na auditoria, que não pode ser apagada nem alterada', async () => {
    const entries = (await call<AuditEntry[]>('GET', '/admin/audit?limit=500')).data;
    const actions = new Set(entries.map((e) => e.action));
    for (const a of [
      'auth.login',
      'auth.login_falhou',
      'auth.senha_alterada',
      'material.criado',
      'orcamento.status_alterado',
      'usuario.criado',
      'usuario.desbloqueado',
      'auth.recuperacao_concluida',
      'sistema.reset',
      'acesso.negado',
    ]) {
      expect(actions, a).toContain(a);
    }
    const { rows } = await pool.query<{ tgname: string }>(
      "SELECT tgname FROM pg_trigger WHERE tgrelid = 'audit_log'::regclass AND NOT tgisinternal ORDER BY tgname",
    );
    expect(rows.map((r) => r.tgname)).toEqual(['audit_log_no_truncate', 'audit_log_no_update']);
    // Por último: o PGlite derruba a conexão depois de um erro.
    await expect(pool.query('DELETE FROM audit_log')).rejects.toThrow(/somente-inclusão/);
  });
});
