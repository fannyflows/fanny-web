/** Loopback bridge methods mirrored from Flutter `ext.fanny.*`. */
export type BridgeMethod =
  | 'ping'
  | 'outline'
  | 'catalog'
  | 'step'
  | 'run'
  | 'runAll'
  | 'report'
  | 'close'
  | 'shot'
  | 'recording';

export type BridgeRequest = {
  id: string;
  method: BridgeMethod;
  params?: Record<string, string>;
};

export type BridgeResponse = {
  id: string;
  ok: boolean;
  error?: string;
  [key: string]: unknown;
};

export const BRIDGE_PROTOCOL = 1;
