/**
 * Avisos em tempo real (Server-Sent Events).
 * Quando um computador altera dados, todos os navegadores abertos recebem
 * o aviso e recarregam a lista correspondente — o mesmo efeito "ao vivo"
 * que a versão anterior tinha dentro de um único navegador.
 */
import type { Request, Response } from 'express';

export type ChangeTopic = 'materials' | 'settings' | 'quotes';

export class ChangeHub {
  private clients = new Set<Response>();

  handle = (req: Request, res: Response) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    this.clients.add(res);
    // Batimento: o navegador usa para perceber conexões "mortas" e reconectar.
    const ping = setInterval(() => res.write('event: ping\ndata: {}\n\n'), 15_000);
    req.on('close', () => {
      clearInterval(ping);
      this.clients.delete(res);
    });
  };

  publish(...topics: ChangeTopic[]) {
    const payload = `data: ${JSON.stringify({ topics })}\n\n`;
    for (const res of this.clients) res.write(payload);
  }

  closeAll() {
    for (const res of this.clients) res.end();
    this.clients.clear();
  }
}
