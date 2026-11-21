/**
 * Cliente HTTP da API do SIGMOL + barramento de mudanças.
 *
 * - `api()` faz a requisição JSON e transforma erros em `ApiError` com a mensagem do servidor.
 * - `invalidate()` avisa os hooks reativos que um recurso mudou.
 * - O EventSource em `/api/events` recebe as mudanças feitas em OUTROS computadores.
 */
export type ChangeTopic = 'materials' | 'settings' | 'quotes';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const BASE = '/api';

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    method: init?.method ?? 'GET',
    headers: init?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  }).catch(() => {
    connection.set(false);
    throw new ApiError('Sem conexão com o servidor SIGMOL.', 0);
  });
  if (response.status >= 502 && response.status <= 504) {
    // Proxy/servidor fora do ar.
    connection.set(false);
    throw new ApiError('Sem conexão com o servidor SIGMOL.', response.status);
  }
  if (!response.ok) {
    let message = `Erro ${response.status} no servidor.`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      /* resposta sem JSON */
    }
    throw new ApiError(message, response.status);
  }
  connection.set(true);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/* ---------------------------- Barramento ---------------------------- */

type Listener = (topics: ChangeTopic[]) => void;
const listeners = new Set<Listener>();
const ALL_TOPICS: ChangeTopic[] = ['materials', 'settings', 'quotes'];

export function invalidate(...topics: ChangeTopic[]): void {
  const list = topics.length ? topics : ALL_TOPICS;
  for (const listener of listeners) listener(list);
}

export function subscribe(listener: Listener): () => void {
  ensureEventStream();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/* ------------------------- Estado da conexão ------------------------ */

type ConnectionListener = (online: boolean) => void;
const connectionListeners = new Set<ConnectionListener>();

export const connection = {
  online: true,
  set(online: boolean) {
    if (online === this.online) return;
    this.online = online;
    for (const l of connectionListeners) l(online);
  },
  subscribe(listener: ConnectionListener): () => void {
    ensureEventStream();
    connectionListeners.add(listener);
    return () => connectionListeners.delete(listener);
  },
};

/* ---------------------- Avisos em tempo real (SSE) ------------------ */

let stream: EventSource | null = null;
let wasDisconnected = false;
let lastBeat = Date.now();
/** O servidor manda um "ping" a cada 15 s; sem nada por 40 s, a conexão está morta. */
const STALE_AFTER_MS = 40_000;

function ensureEventStream(): void {
  if (stream || typeof EventSource === 'undefined') return;
  openStream();
  window.setInterval(() => {
    if (Date.now() - lastBeat > STALE_AFTER_MS) {
      wasDisconnected = true;
      connection.set(false);
      stream?.close();
      openStream();
    }
  }, 10_000);
}

function openStream(): void {
  lastBeat = Date.now();
  stream = new EventSource(`${BASE}/events`);
  stream.addEventListener('ping', () => {
    lastBeat = Date.now();
    connection.set(true);
    if (wasDisconnected) invalidate();
    wasDisconnected = false;
  });
  stream.onopen = () => {
    lastBeat = Date.now();
    connection.set(true);
    // Depois de uma queda, recarrega tudo: podemos ter perdido avisos.
    if (wasDisconnected) invalidate();
    wasDisconnected = false;
  };
  stream.onerror = () => {
    wasDisconnected = true;
    connection.set(false);
    // Resposta de erro (ex.: 502) faz o navegador desistir da conexão: reabrimos nós mesmos.
    const current = stream;
    if (current?.readyState === EventSource.CLOSED) {
      window.setTimeout(() => {
        if (stream === current) openStream();
      }, 3000);
    }
  };
  stream.onmessage = (event) => {
    lastBeat = Date.now();
    try {
      const data = JSON.parse(event.data) as { topics?: ChangeTopic[] };
      if (data.topics?.length) invalidate(...data.topics);
    } catch {
      /* mensagem inválida: ignora */
    }
  };
}
