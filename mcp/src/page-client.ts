import { createServer, type Server as HttpServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';

export type PageCallResult = Record<string, unknown>;

type Pending = {
  resolve: (value: PageCallResult) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
};

/**
 * Loopback WebSocket hub. The browser page connects with `?token=…`.
 * The MCP server calls methods on the connected page.
 */
export class PageBridgeHub {
  private http: HttpServer | undefined;
  private wss: WebSocketServer | undefined;
  private socket: WebSocket | undefined;
  private readonly pending = new Map<string, Pending>();
  private nextId = 1;
  readonly token: string;
  private port = 0;

  constructor(token = randomBytes(16).toString('hex')) {
    this.token = token;
  }

  get uri(): string {
    return `ws://127.0.0.1:${this.port}`;
  }

  get uriWithToken(): string {
    return `${this.uri}/?token=${this.token}`;
  }

  async listen(preferredPort = 0): Promise<void> {
    this.http = createServer((_req, res) => {
      res.writeHead(404);
      res.end();
    });
    this.wss = new WebSocketServer({ noServer: true });

    this.http.on('upgrade', (request, socket, head) => {
      try {
        const host = request.headers.host ?? '127.0.0.1';
        const url = new URL(request.url ?? '/', `http://${host}`);
        const token = url.searchParams.get('token');
        if (token !== this.token) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
        this.wss!.handleUpgrade(request, socket, head, (ws) => {
          this.attach(ws);
        });
      } catch {
        socket.destroy();
      }
    });

    await new Promise<void>((resolve, reject) => {
      this.http!.once('error', reject);
      this.http!.listen(preferredPort, '127.0.0.1', () => {
        const address = this.http!.address();
        if (address && typeof address === 'object') this.port = address.port;
        resolve();
      });
    });
  }

  private attach(ws: WebSocket): void {
    if (this.socket && this.socket.readyState === this.socket.OPEN) {
      this.socket.close();
    }
    this.socket = ws;
    ws.on('message', (raw) => {
      let message: { id?: string; ok?: boolean; error?: string };
      try {
        message = JSON.parse(String(raw)) as {
          id?: string;
          ok?: boolean;
          error?: string;
        };
      } catch {
        return;
      }
      if (!message.id) return;
      const waiter = this.pending.get(message.id);
      if (!waiter) return;
      clearTimeout(waiter.timer);
      this.pending.delete(message.id);
      waiter.resolve(message as PageCallResult);
    });
    ws.on('close', () => {
      if (this.socket === ws) this.socket = undefined;
    });
  }

  get connected(): boolean {
    return Boolean(this.socket && this.socket.readyState === this.socket.OPEN);
  }

  async call(
    method: string,
    params: Record<string, string> = {},
    timeoutMs = 30_000,
  ): Promise<PageCallResult> {
    if (!this.connected || !this.socket) {
      throw new Error(
        'No page is connected to the Fanny Web MCP bridge. Open the app with the bridge URL and token.',
      );
    }
    const id = String(this.nextId++);
    const payload = JSON.stringify({ id, method, params });
    return await new Promise<PageCallResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Page bridge call "${method}" timed out`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.socket!.send(payload);
    });
  }

  async close(): Promise<void> {
    for (const [id, waiter] of this.pending) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error('Page bridge closed'));
      this.pending.delete(id);
    }
    this.socket?.close();
    this.socket = undefined;
    await new Promise<void>((resolve) => {
      this.wss?.close(() => resolve());
    });
    await new Promise<void>((resolve, reject) => {
      if (!this.http) {
        resolve();
        return;
      }
      this.http.close((error) => (error ? reject(error) : resolve()));
    });
    this.wss = undefined;
    this.http = undefined;
  }
}
