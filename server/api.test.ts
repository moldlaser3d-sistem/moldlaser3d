/**
 * Testes de integração da API contra um PostgreSQL real (PGlite embutido),
 * usando o mesmo driver `pg`, as mesmas migrações e o mesmo seed da produção.
 */
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Material, Quote, SystemSettings } from '../src/domain/types';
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

async function call<T>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: (text ? JSON.parse(text) : undefined) as T };
}

beforeAll(async () => {
  pglite = await PGlite.create();
  const port = 55000 + Math.floor(Math.random() * 1000);
  socket = new PGLiteSocketServer({ db: pglite, port, host: '127.0.0.1' });
  await socket.start();
  pool = createPool(`postgres://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`, 1);

  expect(await runMigrations(pool)).toEqual([1]);
  expect(await runMigrations(pool)).toEqual([]); // idempotente
  expect(await seedIfEmpty(pool, { exampleQuotes: true })).toBe(true);
  expect(await seedIfEmpty(pool, { exampleQuotes: true })).toBe(false); // só na 1ª vez

  const app = createApp({
    repositories: createPgRepositories(pool),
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
}, 60_000);

afterAll(async () => {
  server?.close();
  await pool?.end();
  await socket?.stop();
  await pglite?.close();
});

describe('API SIGMOL + PostgreSQL', () => {
  it('responde o health check', async () => {
    const { status, data } = await call<{ ok: boolean; resetEnabled: boolean }>('GET', '/health');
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
