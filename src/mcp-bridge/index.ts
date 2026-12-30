/**
 * In-page MCP bridge client.
 *
 * Import from `@fannyflows/web/mcp-bridge` only behind a development or feature
 * flag. Do not ship this entry to end-user production bundles.
 */

export {
  connectMcpBridge,
  type ConnectMcpBridgeOptions,
  type McpBridgeConnection,
} from './connect.js';
export {
  createMcpBridgeHost,
  type McpBridgeHost,
  type McpBridgeHostOptions,
} from './host.js';
export { collectOutlineLines } from './outline.js';
export {
  BRIDGE_PROTOCOL,
  type BridgeMethod,
  type BridgeRequest,
  type BridgeResponse,
} from './protocol.js';
