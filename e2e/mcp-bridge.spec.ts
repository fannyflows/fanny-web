import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

/**
 * Field desk connects to a loopback bridge when Fanny is on and the MCP
 * query params are present. This test plays the server side of that channel
 * (no Playwright/CDP inside the MCP protocol itself).
 */
test('Field desk answers ping, outline, step, run, and recording over the bridge', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium',
    'MCP bridge coverage runs on Chromium',
  );

  const token = 'e2e-bridge-token';
  const http = createServer((_req, res) => {
    res.writeHead(404);
    res.end();
  });
  const wss = new WebSocketServer({ noServer: true });
  let client: WebSocket | undefined;
  const pending = new Map<
    string,
    { resolve: (value: Record<string, unknown>) => void }
  >();
  let nextId = 1;

  http.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.searchParams.get('token') !== token) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      client = ws;
      ws.on('message', (raw) => {
        const message = JSON.parse(String(raw)) as {
          id: string;
          ok?: boolean;
        };
        const waiter = pending.get(message.id);
        if (!waiter) return;
        pending.delete(message.id);
        waiter.resolve(message as Record<string, unknown>);
      });
    });
  });

  await new Promise<void>((resolve) => {
    http.listen(0, '127.0.0.1', () => resolve());
  });
  const address = http.address();
  if (!address || typeof address === 'string') {
    throw new Error('Expected TCP address');
  }
  const bridgeUrl = `ws://127.0.0.1:${address.port}`;

  const call = async (
    method: string,
    params: Record<string, string> = {},
  ): Promise<Record<string, unknown>> => {
    if (!client || client.readyState !== WebSocket.OPEN) {
      throw new Error('Page is not connected');
    }
    const id = String(nextId++);
    const result = new Promise<Record<string, unknown>>((resolve) => {
      pending.set(id, { resolve });
    });
    client.send(JSON.stringify({ id, method, params }));
    return result;
  };

  await page.goto(
    `/?fanny=1&fannyMcp=${encodeURIComponent(bridgeUrl)}&fannyMcpToken=${token}`,
  );
  await expect(page.getByTestId('emailField')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.fannyMcpBridge), null, {
    timeout: 15_000,
  });
  await expect.poll(async () => Boolean(client)).toBe(true);

  const ping = await call('ping');
  expect(ping.ok).toBe(true);
  expect(ping.protocol).toBe(1);
  expect(Array.isArray(ping.actions)).toBe(true);

  const outline = await call('outline');
  expect(outline.ok).toBe(true);
  expect(JSON.stringify(outline.lines)).toContain('emailField');

  await call('recording', { action: 'start' });
  const step = await call('step', {
    action: 'ui.enterText',
    params: JSON.stringify({
      key: 'emailField',
      text: 'ada@field.test',
    }),
  });
  expect(step.ok).toBe(true);

  const run = await call('run', {
    flowId: 'login_missing',
  });
  expect(run.ok).toBe(true);
  expect(run.started).toBe(true);

  await expect
    .poll(async () => {
      const report = await call('report', { format: 'json' });
      const body = JSON.parse(String(report.report ?? '{}')) as {
        status?: string;
      };
      return body.status;
    })
    .toBe('completed');

  await call('recording', { action: 'stop' });
  const exported = await call('recording', {
    action: 'export',
    id: 'mcp_e2e',
    name: 'MCP e2e',
  });
  expect(exported.ok).toBe(true);
  expect(String(exported.catalog)).toContain('mcp_e2e');

  client?.close();
  await new Promise<void>((resolve) => http.close(() => resolve()));
  wss.close();
});
