/**
 * Rotas de autenticação (/api/auth/...), administração de usuários
 * (/api/users, /api/audit) e os middlewares que protegem o resto da API.
 */
import express, { type NextFunction, type Request, type Response } from 'express';
import { RateLimiter } from '../auth/rateLimit';
import { type AuthService, HttpError, type RequestMeta, type Session } from '../auth/service';
import { parseCookies } from './security';

export const SESSION_COOKIE = 'sigmol_sessao';
const COOKIE_MAX_AGE_S = 12 * 60 * 60;

type Handler = (req: Request, res: Response) => Promise<unknown>;
const route = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).catch(next);
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const body = (req: Request): Record<string, unknown> => (isObject(req.body) ? req.body : {});

export function requestMeta(req: Request): RequestMeta {
  const ip = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '') || null;
  return { ip, userAgent: req.get('user-agent') ?? null };
}

export const getSession = (res: Response): Session => res.locals.session as Session;

function setSessionCookie(req: Request, res: Response, token: string) {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${COOKIE_MAX_AGE_S}`,
  ];
  if (req.secure) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response) {
  res.append('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
}

/** Rotas que continuam liberadas enquanto a pessoa ainda não trocou a senha inicial. */
const ALLOWED_BEFORE_PASSWORD_CHANGE = new Set(['/auth/me', '/auth/logout', '/auth/change-password']);

export function createAuthMiddleware(service: AuthService) {
  /** Exige sessão válida; bloqueia tudo (menos a troca de senha) até trocar a senha inicial. */
  const requireSession = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
      const session = await service.getSession(token);
      if (!session) {
        if (token) clearSessionCookie(res);
        res.status(401).json({ error: 'Sua sessão expirou. Entre novamente.' });
        return;
      }
      if (session.user.mustChangePassword && !ALLOWED_BEFORE_PASSWORD_CHANGE.has(req.path)) {
        res.status(403).json({ error: 'Troque a senha inicial para continuar.', code: 'troca_de_senha' });
        return;
      }
      res.locals.session = session;
      next();
    } catch (err) {
      next(err);
    }
  };

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    const session = getSession(res);
    if (session.user.role !== 'admin') {
      void service.audit({
        userId: session.user.id,
        username: session.user.username,
        action: 'acesso.negado',
        success: false,
        details: { rota: `${req.method} ${req.baseUrl}${req.path}` },
        meta: requestMeta(req),
      });
      res.status(403).json({ error: 'Apenas administradores podem fazer isso.' });
      return;
    }
    next();
  };

  return { requireSession, requireAdmin };
}

/** Rotas públicas: login e recuperação de senha. */
export function createPublicAuthRouter(service: AuthService) {
  const router = express.Router();
  // Por computador: 20 tentativas de login a cada 15 min; 6 pedidos de código por hora.
  const loginLimiter = new RateLimiter(20, 15 * 60_000);
  const recoveryLimiter = new RateLimiter(6, 60 * 60_000);
  const confirmLimiter = new RateLimiter(15, 15 * 60_000);

  const limited = (limiter: RateLimiter, req: Request, res: Response) => {
    const wait = limiter.hit(requestMeta(req).ip ?? 'desconhecido');
    if (!wait) return false;
    res.setHeader('Retry-After', String(wait));
    res.status(429).json({ error: `Muitas tentativas a partir deste computador. Aguarde ${Math.ceil(wait / 60)} min.` });
    return true;
  };

  router.post(
    '/login',
    route(async (req, res) => {
      if (limited(loginLimiter, req, res)) return;
      const { username, password } = body(req);
      const { user, token } = await service.login(username, password, requestMeta(req));
      setSessionCookie(req, res, token);
      res.json({ user });
    }),
  );

  router.get('/recovery/channels', (_req, res) => {
    res.json({ channels: service.recoveryChannels() });
  });

  router.post(
    '/recovery/request',
    route(async (req, res) => {
      if (limited(recoveryLimiter, req, res)) return;
      const { username, channel } = body(req);
      await service.requestRecovery(username, channel, requestMeta(req));
      res.json({
        ok: true,
        message:
          'Se o usuário existir e tiver esse contato cadastrado, um código de 6 dígitos foi enviado. Ele vale por 15 minutos.',
      });
    }),
  );

  router.post(
    '/recovery/confirm',
    route(async (req, res) => {
      if (limited(confirmLimiter, req, res)) return;
      await service.confirmRecovery(body(req), requestMeta(req));
      res.json({ ok: true });
    }),
  );

  return router;
}

/** Rotas da própria conta (exigem sessão). */
export function createAccountRouter(service: AuthService) {
  const router = express.Router();

  router.get('/me', (_req, res) => {
    res.json({ user: getSession(res).user });
  });

  router.post(
    '/logout',
    route(async (req, res) => {
      await service.logout(getSession(res), requestMeta(req));
      clearSessionCookie(res);
      res.status(204).end();
    }),
  );

  router.post(
    '/change-password',
    route(async (req, res) => {
      res.json({ user: await service.changePassword(getSession(res), body(req), requestMeta(req)) });
    }),
  );

  router.put(
    '/me/contacts',
    route(async (req, res) => {
      res.json({ user: await service.updateContacts(getSession(res), body(req), requestMeta(req)) });
    }),
  );

  return router;
}

/** Administração de usuários e consulta da auditoria (exigem administrador). */
export function createAdminRouter(service: AuthService) {
  const router = express.Router();
  const id = (req: Request) => String(req.params.id);

  router.get(
    '/users',
    route(async (_req, res) => {
      res.json(await service.listUsers());
    }),
  );
  router.post(
    '/users',
    route(async (req, res) => {
      res.status(201).json(await service.createUser(getSession(res), body(req), requestMeta(req)));
    }),
  );
  router.patch(
    '/users/:id',
    route(async (req, res) => {
      res.json(await service.updateUser(getSession(res), id(req), body(req), requestMeta(req)));
    }),
  );
  router.post(
    '/users/:id/reset-password',
    route(async (req, res) => {
      res.json(await service.resetPassword(getSession(res), id(req), body(req), requestMeta(req)));
    }),
  );
  router.post(
    '/users/:id/unlock',
    route(async (req, res) => {
      res.json(await service.unlockUser(getSession(res), id(req), requestMeta(req)));
    }),
  );
  router.post(
    '/users/:id/revoke-sessions',
    route(async (req, res) => {
      res.json({ revoked: await service.revokeSessions(getSession(res), id(req), requestMeta(req)) });
    }),
  );

  router.get(
    '/audit',
    route(async (req, res) => {
      const q = req.query;
      const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
      const dateOk = (v: string | undefined) => (v && !Number.isNaN(Date.parse(v)) ? v : undefined);
      res.json(
        await service.listAudit({
          userId: text(q.userId),
          action: text(q.action),
          from: dateOk(text(q.from)),
          to: dateOk(text(q.to)),
          beforeId: Number(q.beforeId) || undefined,
          limit: Number(q.limit) || undefined,
        }),
      );
    }),
  );

  return router;
}

export { HttpError };
