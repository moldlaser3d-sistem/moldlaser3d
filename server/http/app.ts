/**
 * API REST do SIGMOL (`/api/...`) + entrega do front-end compilado.
 * Cada rota corresponde a um método dos contratos de repositório.
 */
import express, { type NextFunction, type Request, type Response } from 'express';
import { resolve } from 'node:path';
import type { QuoteStatus } from '../../src/domain/types';
import type { Repositories } from '../../src/services/database/contracts';
import type { AuthService } from '../auth/service';
import { HttpError } from '../auth/service';
import { NotFoundError } from '../db/repositories';
import {
  createAccountRouter,
  createAdminRouter,
  createAuthMiddleware,
  createPublicAuthRouter,
  getSession,
  requestMeta,
} from './auth';
import type { ChangeHub } from './events';
import { csrfGuard, securityHeaders } from './security';

const QUOTE_STATUSES: QuoteStatus[] = ['pendente', 'aprovado', 'em_producao', 'concluido', 'rejeitado'];

export interface AppOptions {
  repositories: Repositories;
  auth: AuthService;
  hub: ChangeHub;
  staticDir: string | null;
  allowReset: boolean;
  reset: () => Promise<void>;
  checkDatabase: () => Promise<void>;
}

class BadRequestError extends Error {}

type Handler = (req: Request, res: Response) => Promise<unknown>;
/** Encaminha erros de handlers assíncronos para o tratador central. */
const route = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).catch(next);
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function body(req: Request): Record<string, unknown> {
  if (!isObject(req.body)) throw new BadRequestError('Corpo da requisição deve ser um objeto JSON.');
  return req.body;
}

const param = (req: Request, name: string) => String(req.params[name]);

export function createApp(options: AppOptions) {
  const { repositories: repos, hub, auth } = options;
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use('/api', csrfGuard);
  app.use(express.json({ limit: '5mb' }));

  const api = express.Router();
  const { requireSession, requireAdmin } = createAuthMiddleware(auth);

  /** Grava na auditoria quem fez a alteração. */
  const track = (
    req: Request,
    res: Response,
    action: string,
    entity: string,
    entityId: string | null,
    details?: Record<string, unknown>,
  ) => {
    const { user } = getSession(res);
    void auth.audit({ userId: user.id, username: user.username, action, entity, entityId, details, meta: requestMeta(req) });
  };

  /* ------------------- Acesso (público e da conta) ------------------- */
  api.use('/auth', createPublicAuthRouter(auth));

  /* ----------------------------- Sistema ----------------------------- */
  api.get(
    '/health',
    route(async (_req, res) => {
      await options.checkDatabase();
      res.json({ ok: true, database: 'postgresql', resetEnabled: options.allowReset });
    }),
  );

  // Daqui em diante, tudo exige estar logado.
  api.use(requireSession);
  api.use('/auth', createAccountRouter(auth));
  api.use('/admin', requireAdmin);
  api.use('/admin', createAdminRouter(auth));

  api.get('/events', hub.handle);

  api.post(
    '/admin/reset',
    route(async (req, res) => {
      if (!options.allowReset) {
        res.status(403).json({ error: 'Reset desativado neste servidor (SIGMOL_PERMITIR_RESET=false).' });
        return;
      }
      await options.reset();
      track(req, res, 'sistema.reset', 'sistema', null);
      hub.publish('materials', 'settings', 'quotes');
      res.status(204).end();
    }),
  );

  /* ---------------------------- Materiais ---------------------------- */
  api.get(
    '/materials',
    route(async (req, res) => {
      const includeInactive = ['1', 'true'].includes(String(req.query.includeInactive ?? ''));
      res.json(await repos.materials.list({ includeInactive }));
    }),
  );
  api.get(
    '/materials/:id',
    route(async (req, res) => {
      const material = await repos.materials.getById(param(req, 'id'));
      if (!material) throw new NotFoundError('Material não encontrado.');
      res.json(material);
    }),
  );
  api.post(
    '/materials',
    route(async (req, res) => {
      const created = await repos.materials.create(body(req) as never);
      track(req, res, 'material.criado', 'material', created.id, { nome: created.name });
      hub.publish('materials');
      res.status(201).json(created);
    }),
  );
  api.patch(
    '/materials/:id',
    route(async (req, res) => {
      const updated = await repos.materials.update(param(req, 'id'), body(req));
      track(req, res, 'material.alterado', 'material', updated.id, { nome: updated.name, campos: Object.keys(body(req)) });
      hub.publish('materials');
      res.json(updated);
    }),
  );
  api.delete(
    '/materials/:id',
    route(async (req, res) => {
      const material = await repos.materials.getById(param(req, 'id'));
      await repos.materials.remove(param(req, 'id'));
      track(req, res, 'material.removido', 'material', param(req, 'id'), { nome: material?.name });
      hub.publish('materials');
      res.status(204).end();
    }),
  );

  /* -------------------------- Configurações -------------------------- */
  api.get(
    '/settings',
    route(async (_req, res) => {
      res.json(await repos.settings.get());
    }),
  );
  api.put(
    '/settings/machine',
    route(async (req, res) => {
      const saved = await repos.settings.saveMachine(body(req) as never);
      track(req, res, 'config.maquina_alterada', 'configuracao', 'maquina');
      hub.publish('settings');
      res.json(saved);
    }),
  );
  api.put(
    '/settings/financial',
    route(async (req, res) => {
      const saved = await repos.settings.saveFinancial(body(req) as never);
      track(req, res, 'config.financeiro_alterado', 'configuracao', 'financeiro');
      hub.publish('settings');
      res.json(saved);
    }),
  );

  /* --------------------------- Orçamentos ---------------------------- */
  api.get(
    '/quotes',
    route(async (req, res) => {
      const status = String(req.query.status ?? 'todos');
      if (status !== 'todos' && !QUOTE_STATUSES.includes(status as QuoteStatus)) {
        throw new BadRequestError('Status inválido.');
      }
      res.json(
        await repos.quotes.list({ status: status as QuoteStatus | 'todos', search: String(req.query.search ?? '') }),
      );
    }),
  );
  api.get(
    '/quotes/:id',
    route(async (req, res) => {
      const quote = await repos.quotes.getById(param(req, 'id'));
      if (!quote) throw new NotFoundError('Orçamento não encontrado.');
      res.json(quote);
    }),
  );
  api.post(
    '/quotes',
    route(async (req, res) => {
      const created = await repos.quotes.create(body(req) as never);
      track(req, res, 'orcamento.criado', 'orcamento', created.id, { codigo: created.code, cliente: created.client.name });
      hub.publish('quotes');
      res.status(201).json(created);
    }),
  );
  api.patch(
    '/quotes/:id',
    route(async (req, res) => {
      const updated = await repos.quotes.update(param(req, 'id'), body(req));
      track(req, res, 'orcamento.alterado', 'orcamento', updated.id, { codigo: updated.code, campos: Object.keys(body(req)) });
      hub.publish('quotes');
      res.json(updated);
    }),
  );
  api.post(
    '/quotes/:id/status',
    route(async (req, res) => {
      const { status, note } = body(req);
      if (!QUOTE_STATUSES.includes(status as QuoteStatus)) throw new BadRequestError('Status inválido.');
      const updated = await repos.quotes.changeStatus(
        param(req, 'id'),
        status as QuoteStatus,
        typeof note === 'string' && note ? note : undefined,
      );
      track(req, res, 'orcamento.status_alterado', 'orcamento', updated.id, { codigo: updated.code, status });
      hub.publish('quotes');
      res.json(updated);
    }),
  );
  api.delete(
    '/quotes/:id',
    route(async (req, res) => {
      const quote = await repos.quotes.getById(param(req, 'id'));
      await repos.quotes.remove(param(req, 'id'));
      track(req, res, 'orcamento.removido', 'orcamento', param(req, 'id'), { codigo: quote?.code, cliente: quote?.client.name });
      hub.publish('quotes');
      res.status(204).end();
    }),
  );

  api.use((_req, res) => {
    res.status(404).json({ error: 'Rota da API não encontrada.' });
  });

  app.use('/api', api);

  /* ------------------------- Front-end (SPA) ------------------------- */
  if (options.staticDir) {
    const staticDir = options.staticDir;
    app.use(express.static(staticDir, { index: false, maxAge: '1h' }));
    // Qualquer outra rota devolve o index.html (rotas do React Router).
    app.get(/.*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(resolve(staticDir, 'index.html'));
    });
  }

  /* ------------------------- Tratador de erros ----------------------- */
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, ...err.extra });
      return;
    }
    if (err instanceof NotFoundError) {
      res.status(404).json({ error: err.message });
      return;
    }
    if (err instanceof BadRequestError || (isObject(err) && err.type === 'entity.parse.failed')) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'JSON inválido.' });
      return;
    }
    // Erros de dados do PostgreSQL (22xxx: valor inválido, 23xxx: restrição violada).
    const code = isObject(err) && typeof err.code === 'string' ? err.code : '';
    if (code.startsWith('22') || code.startsWith('23')) {
      res.status(400).json({ error: `Dados inválidos: ${(err as unknown as Error).message}` });
      return;
    }
    console.error('[api] erro inesperado:', err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  });

  return app;
}
