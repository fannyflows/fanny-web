# @fannyflows/mcp

Stdio [MCP](https://modelcontextprotocol.io/) server for
[Fanny Web](https://fannyflows.dev/web/). Coding agents call the same tools as
Flutter `fanny_mcp`; the page talks to Fanny over a loopback WebSocket.

**Dev only.** Load the in-page bridge behind a feature flag. Do not ship the
MCP server or bridge into production user builds.

## Install

```sh
npm install -g @fannyflows/mcp
# or: npx @fannyflows/mcp --help
```

The CLI binary is `fanny-mcp` (alias `fanny-web-mcp`). Pair with the
`@fannyflows/web` package’s `@fannyflows/web/mcp-bridge` entry in your app.

## Quick start

```sh
fanny-mcp --allow-mutations --bridge-uri-file=.fanny-mcp-uri
```

Point the page at the URI/token from that file (`?fanny=1&fannyMcp=…&fannyMcpToken=…`).
Full setup, tools, and security notes: [doc/mcp.md](../doc/mcp.md).

## Docs

- [MCP bridge](../doc/mcp.md)
- [Fanny Web](https://fannyflows.dev/web/)
- [Repository](https://github.com/fannyflows/fanny-web)
