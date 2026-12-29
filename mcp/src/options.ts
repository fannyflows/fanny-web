import { writeFileSync } from 'node:fs';

export type BridgeOptions = {
  allowMutations: boolean;
  port: number;
  token: string | undefined;
  uriFile: string | undefined;
  outlineInitialDelayMs: number;
  outlineSampleIntervalMs: number;
  outlineBudgetMs: number;
};

export const bridgeUsage = `Usage: fanny-web-mcp [options]

Stdio MCP server for Fanny Web. Binds a loopback WebSocket (127.0.0.1) that
the page connects to when Fanny is enabled.

Options:
  --allow-mutations              Advertise write tools (step, run, run_all, close, recording start/stop)
  --port <n>                     Preferred loopback port (default: ephemeral)
  --token <secret>               Shared token (default: random)
  --bridge-uri-file <path>       Write ws://127.0.0.1:PORT/?token=… for the page
  --outline-initial-delay-ms <n> Delay before sampling a post-step outline (default: 150)
  --outline-sample-interval-ms <n>
  --outline-budget-ms <n>
  -h, --help                     Show this help
`;

function parseDuration(name: string, value: string, minimum: number): number {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < minimum) {
    throw new FormatError(`${name} must be an integer >= ${minimum}`);
  }
  return n;
}

export class FormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FormatError';
  }
}

export function parseBridgeOptions(
  args: string[],
  environment: NodeJS.ProcessEnv = process.env,
): BridgeOptions {
  let allowMutations = false;
  let port = 0;
  let token = environment.FANNY_MCP_TOKEN?.trim() || undefined;
  let uriFile = environment.FANNY_MCP_BRIDGE_URI_FILE?.trim() || undefined;
  let outlineInitialDelayMs = 150;
  let outlineSampleIntervalMs = 200;
  let outlineBudgetMs = 1800;

  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!;
    if (arg === '--allow-mutations') {
      allowMutations = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') continue;

    const separator = arg.indexOf('=');
    const name = separator < 0 ? arg : arg.slice(0, separator);
    const value =
      separator < 0
        ? index + 1 < args.length
          ? args[++index]
          : undefined
        : arg.slice(separator + 1);
    if (!value || value.startsWith('--')) {
      throw new FormatError(`Missing value for ${name}.`);
    }
    switch (name) {
      case '--port':
        port = parseDuration(name, value, 0);
        break;
      case '--token':
        token = value;
        break;
      case '--bridge-uri-file':
        uriFile = value;
        break;
      case '--outline-initial-delay-ms':
        outlineInitialDelayMs = parseDuration(name, value, 0);
        break;
      case '--outline-sample-interval-ms':
        outlineSampleIntervalMs = parseDuration(name, value, 1);
        break;
      case '--outline-budget-ms':
        outlineBudgetMs = parseDuration(name, value, 1);
        break;
      default:
        throw new FormatError(`Unknown option "${name}".`);
    }
  }

  return {
    allowMutations,
    port,
    token,
    uriFile,
    outlineInitialDelayMs,
    outlineSampleIntervalMs,
    outlineBudgetMs,
  };
}

export function writeBridgeUriFile(path: string, uri: string): void {
  writeFileSync(path, `${uri}\n`, { encoding: 'utf8', mode: 0o600 });
}
