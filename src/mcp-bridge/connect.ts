import type { McpBridgeHost } from './host.js';
import type {
  BridgeMethod,
  BridgeRequest,
  BridgeResponse,
} from './protocol.js';

export type ConnectMcpBridgeOptions = {
  /** `ws://127.0.0.1:PORT` — loopback only. */
  url: string;
  /** Shared secret required by the MCP server. */
  token: string;
  host: McpBridgeHost;
  /** WebSocket implementation (tests). Defaults to global `WebSocket`. */
  WebSocketImpl?: typeof WebSocket;
};

export type McpBridgeConnection = {
  readonly ready: Promise<void>;
  close(): void;
};

function withToken(url: string, token: string): string {
  const parsed = new URL(url);
  if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
    throw new Error('MCP bridge URL must target 127.0.0.1 or localhost');
  }
  parsed.searchParams.set('token', token);
  return parsed.toString();
}

/**
 * Connect the in-page host to a loopback MCP WebSocket server.
 *
 * Call only when Fanny is enabled behind a development or feature flag.
 */
export function connectMcpBridge(
  options: ConnectMcpBridgeOptions,
): McpBridgeConnection {
  const Socket = options.WebSocketImpl ?? WebSocket;
  const socket = new Socket(withToken(options.url, options.token));
  let settleReady: () => void;
  let rejectReady: (error: Error) => void;
  const ready = new Promise<void>((resolve, reject) => {
    settleReady = resolve;
    rejectReady = reject;
  });

  socket.addEventListener('open', () => settleReady());
  socket.addEventListener('error', () => {
    rejectReady(new Error('MCP bridge WebSocket failed'));
  });
  socket.addEventListener('message', (event) => {
    void (async () => {
      let request: BridgeRequest;
      try {
        request = JSON.parse(String(event.data)) as BridgeRequest;
      } catch {
        return;
      }
      if (!request?.id || !request.method) return;
      const body = await options.host.dispatch(
        request.method as BridgeMethod,
        request.params ?? {},
      );
      const response: BridgeResponse = {
        id: request.id,
        ok: body.ok === true,
        ...body,
      };
      if (socket.readyState === Socket.OPEN) {
        socket.send(JSON.stringify(response));
      }
    })();
  });

  return {
    ready,
    close() {
      socket.close();
      options.host.destroy();
    },
  };
}
