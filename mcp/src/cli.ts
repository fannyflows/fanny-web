#!/usr/bin/env node
import {
  bridgeUsage,
  FormatError,
  parseBridgeOptions,
  writeBridgeUriFile,
} from './options.js';
import { PageBridgeHub } from './page-client.js';
import { startFannyWebMcpServer } from './server.js';

async function main(args: string[]): Promise<void> {
  if (args.includes('--help') || args.includes('-h')) {
    process.stderr.write(bridgeUsage);
    return;
  }

  let options;
  try {
    options = parseBridgeOptions(args, process.env);
  } catch (error) {
    const message =
      error instanceof FormatError ? error.message : String(error);
    process.stderr.write(`fanny-web-mcp: ${message}\n${bridgeUsage}`);
    process.exitCode = 64;
    return;
  }

  const hub = new PageBridgeHub(options.token);
  const started = await startFannyWebMcpServer(options, hub);
  if (options.uriFile) {
    writeBridgeUriFile(options.uriFile, hub.uriWithToken);
  }
  process.stderr.write(
    `fanny-web-mcp listening on ${hub.uri} (token required)\n`,
  );

  const shutdown = async () => {
    await started.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void main(process.argv.slice(2));
