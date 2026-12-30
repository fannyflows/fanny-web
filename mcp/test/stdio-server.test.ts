import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  untrustedAppDataClose,
  untrustedAppDataOpen,
  unwrapUntrustedAppData,
} from '../src/untrusted.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

type FakeState = {
  outline: string[];
  recording: boolean;
  steps: Array<Record<string, unknown>>;
};

function contentText(result: {
  content: Array<{ type: string; text?: string }>;
}): string {
  const text = result.content.find((item) => item.type === 'text');
  return text?.text ?? '';
}

function structured(result: {
  structuredContent?: Record<string, unknown>;
}): Record<string, unknown> {
  return result.structuredContent ?? {};
}

describe('@fannyflows/mcp stdio server', () => {
  let client: Client;
  let transport: StdioClientTransport;
  let page: WebSocket;
  const state: FakeState = {
    outline: ['type=button text="Sign in" key=signInButton'],
    recording: false,
    steps: [],
  };

  beforeAll(async () => {
    const token = 'test-token';
    const port = 17865;
    transport = new StdioClientTransport({
      command: 'npx',
      args: [
        'tsx',
        'src/cli.ts',
        '--allow-mutations',
        '--token',
        token,
        '--port',
        String(port),
        '--outline-initial-delay-ms',
        '0',
        '--outline-sample-interval-ms',
        '10',
        '--outline-budget-ms',
        '40',
      ],
      cwd: root,
      stderr: 'pipe',
    });
    client = new Client({ name: 'test', version: '1' });
    await client.connect(transport);

    await new Promise((r) => setTimeout(r, 400));
    page = new WebSocket(`ws://127.0.0.1:${port}/?token=${token}`);
    await new Promise<void>((resolve, reject) => {
      page.once('open', () => resolve());
      page.once('error', reject);
    });
    page.on('message', (raw) => {
      const request = JSON.parse(String(raw)) as {
        id: string;
        method: string;
        params?: Record<string, string>;
      };
      const reply = (body: Record<string, unknown>) => {
        page.send(JSON.stringify({ id: request.id, ...body }));
      };
      switch (request.method) {
        case 'ping':
          reply({
            ok: true,
            protocol: 1,
            flows: 2,
            actions: ['ui.tap', 'ui.enterText'],
            features: ['stepRecording', 'stepExpect', 'recordingExport'],
            isRunning: false,
            isRecording: state.recording,
          });
          break;
        case 'outline':
          reply({ ok: true, lines: state.outline });
          break;
        case 'catalog':
          reply({
            ok: true,
            flows: [
              {
                id: 'sign_in',
                name: 'Sign in',
                mutates: false,
                hidden: true,
                excludeFromRunAll: false,
                tags: [],
                steps: 3,
              },
            ],
          });
          break;
        case 'step': {
          const action = request.params?.action ?? '';
          if (action === 'ui.miss') {
            reply({
              ok: false,
              error: 'not found',
              action,
              outline: state.outline,
            });
            break;
          }
          if (action === ' ') {
            reply({ ok: false, error: 'step requires a nonempty action.' });
            break;
          }
          if (state.recording) {
            state.steps.push({
              id: `step-${state.steps.length + 1}`,
              name: action,
              action,
              params: JSON.parse(request.params?.params ?? '{}'),
            });
          }
          if (action === 'ui.enterText') {
            state.outline = [
              'type=input text="ada@field.test" key=emailField',
              'type=button text="Sign in" key=signInButton',
            ];
          }
          reply({
            ok: true,
            action,
            result: { status: 'ok' },
            ...(state.recording
              ? { recorded: state.steps[state.steps.length - 1] }
              : {}),
          });
          break;
        }
        case 'run':
          reply({
            ok: true,
            started: true,
            flowIds: [request.params?.flowId ?? 'sign_in'],
            steps: 3,
          });
          break;
        case 'runAll':
          reply({
            ok: true,
            started: true,
            flowIds: ['sign_in', 'find_job'],
            steps: 10,
          });
          break;
        case 'report':
          reply({
            ok: true,
            format: request.params?.format ?? 'json',
            flowId: 'sign_in',
            report: JSON.stringify({
              status: 'completed',
              summary: { success: 3 },
              flow: { id: 'sign_in' },
              steps: [],
            }),
          });
          break;
        case 'close':
          reply({ ok: true });
          break;
        case 'shot':
          reply({
            ok: false,
            error: 'fanny_shot has no pixel capture on this host',
          });
          break;
        case 'recording': {
          const action = request.params?.action ?? 'status';
          if (action === 'start') {
            state.recording = true;
            state.steps = [];
            reply({ ok: true, action, started: true, isRecording: true });
            break;
          }
          if (action === 'stop') {
            state.recording = false;
            reply({
              ok: true,
              action,
              stopped: true,
              isRecording: false,
              hasLatest: true,
              steps: state.steps.length,
            });
            break;
          }
          if (action === 'export') {
            reply({
              ok: true,
              action,
              catalog: JSON.stringify({
                fannyFlow: '1.0',
                flows: [
                  {
                    id: request.params?.id ?? 'recorded',
                    name: request.params?.name ?? 'Recorded',
                    steps: state.steps,
                  },
                ],
              }),
              hasLatest: true,
              steps: state.steps.length,
            });
            break;
          }
          reply({
            ok: true,
            action,
            isRecording: state.recording,
            hasLatest: state.steps.length > 0,
            steps: state.steps.length,
          });
          break;
        }
        default:
          reply({ ok: false, error: `unknown ${request.method}` });
      }
    });
  }, 30_000);

  afterAll(async () => {
    page?.close();
    await client?.close();
  });

  it('lists tools and answers ping with mutations allowed', async () => {
    const tools = await client.listTools();
    const names = tools.tools.map((tool) => tool.name).sort();
    expect(names).toEqual(
      [
        'fanny_catalog',
        'fanny_close',
        'fanny_outline',
        'fanny_ping',
        'fanny_recording',
        'fanny_report',
        'fanny_run',
        'fanny_run_all',
        'fanny_shot',
        'fanny_step',
      ].sort(),
    );

    const ping = await client.callTool({ name: 'fanny_ping', arguments: {} });
    expect(structured(ping).mutationsAllowed).toBe(true);
    expect(structured(ping).ok).toBe(true);
    expect(contentText(ping)).toContain(untrustedAppDataOpen);
  });

  it('returns a compact outline framed as untrusted data', async () => {
    const outline = await client.callTool({
      name: 'fanny_outline',
      arguments: {},
    });
    const text = contentText(outline);
    expect(text.startsWith(untrustedAppDataOpen)).toBe(true);
    expect(text.endsWith(untrustedAppDataClose)).toBe(true);
    expect(unwrapUntrustedAppData(text)).toContain('fanny-outline/1');
    expect(unwrapUntrustedAppData(text)).toContain('key=signInButton');
    expect(structured(outline).untrustedAppData).toBe(true);
  });

  it('runs a step, run, report, and recording export session', async () => {
    await client.callTool({
      name: 'fanny_recording',
      arguments: { action: 'start' },
    });
    const step = await client.callTool({
      name: 'fanny_step',
      arguments: {
        action: 'ui.enterText',
        params: { key: 'emailField', text: 'ada@field.test' },
        snapshot: false,
      },
    });
    expect(structured(step).ok).toBe(true);

    const run = await client.callTool({
      name: 'fanny_run',
      arguments: { flowId: 'sign_in' },
    });
    expect(structured(run).started).toBe(true);
    expect(structured(run).flowIds).toEqual(['sign_in']);

    const report = await client.callTool({
      name: 'fanny_report',
      arguments: { format: 'json' },
    });
    expect(structured(report).ok).toBe(true);

    await client.callTool({
      name: 'fanny_recording',
      arguments: { action: 'stop' },
    });
    const exported = await client.callTool({
      name: 'fanny_recording',
      arguments: {
        action: 'export',
        id: 'sign_in_smoke',
        name: 'Sign in smoke',
      },
    });
    expect(structured(exported).ok).toBe(true);
    expect(String(structured(exported).catalog)).toContain('sign_in_smoke');
    expect(contentText(exported)).toContain(untrustedAppDataOpen);
  });

  it('keeps read-only servers free of mutation tools', async () => {
    const readOnlyTransport = new StdioClientTransport({
      command: 'npx',
      args: ['tsx', 'src/cli.ts', '--token', 'ro-token', '--port', '17866'],
      cwd: root,
      stderr: 'pipe',
    });
    const readOnly = new Client({ name: 'ro', version: '1' });
    await readOnly.connect(readOnlyTransport);
    const tools = await readOnly.listTools();
    const names = tools.tools.map((tool) => tool.name);
    expect(names).toContain('fanny_ping');
    expect(names).not.toContain('fanny_step');
    expect(names).not.toContain('fanny_run');
    await readOnly.close();
  }, 20_000);
});
