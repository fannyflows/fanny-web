import {
  fieldDeskCatalog,
  refreshHostCatalog,
  runAllFlows,
} from './catalog.js';
import { captureFieldDesk } from './screenshot.js';
import { isFannyEnabled } from './fanny-flag.js';
import { registerFieldDeskActions } from './handlers.js';
import { resolveL10n } from './app.js';
import { resetToHome } from './state.js';

/**
 * Connect Field desk to a local Fanny Web MCP bridge when Fanny is on and
 * the page was opened with bridge URL + token query params (or Vite defines).
 */
export async function bootMcpBridge(): Promise<void> {
  if (!isFannyEnabled()) return;

  const params = new URLSearchParams(location.search);
  const url =
    params.get('fannyMcp') ??
    (typeof import.meta.env.VITE_FANNY_MCP_URL === 'string'
      ? import.meta.env.VITE_FANNY_MCP_URL
      : '');
  const token =
    params.get('fannyMcpToken') ??
    (typeof import.meta.env.VITE_FANNY_MCP_TOKEN === 'string'
      ? import.meta.env.VITE_FANNY_MCP_TOKEN
      : '');
  if (!url || !token) return;

  const { connectMcpBridge, createMcpBridgeHost } =
    await import('../../../src/mcp-bridge/index.js');

  await refreshHostCatalog();
  const host = createMcpBridgeHost({
    enabled: true,
    catalog: () => fieldDeskCatalog(),
    captureScreenshot: async () => (await captureFieldDesk()).png,
    registerActions: (runner) => {
      registerFieldDeskActions(runner, {
        setPace: () => undefined,
        resetToHome,
      });
    },
    resolveL10n,
    runAllFlows,
    resetBeforeFlow: resetToHome,
  });

  const connection = connectMcpBridge({ url, token, host });
  await connection.ready;
  window.fannyMcpBridge = { close: () => connection.close() };
}

declare global {
  interface Window {
    fannyMcpBridge?: { close: () => void };
  }
}
