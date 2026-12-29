import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CatalogValidationError,
  getVendoredSchema,
  loadCatalog,
  validateCatalog,
} from './index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const vendoredBytes = readFileSync(join(root, 'schema', '1.0.json'));

describe('loadCatalog / validateCatalog', () => {
  it('defaults missing fannyFlow to 1.0', () => {
    const result = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
        },
      ],
    });
    expect(result.version).toBe('1.0');
    expect(result.catalog.fannyFlow).toBe('1.0');
    expect(result.warning).toBeUndefined();
  });

  it('accepts fannyFlow 1.0', () => {
    const result = loadCatalog({
      fannyFlow: '1.0',
      $schema: 'https://fannyflows.dev/schema/1.0.json',
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'ok', name: 'Ok', action: 'test.ok', params: {} }],
        },
      ],
    });
    expect(result.version).toBe('1.0');
    expect(result.catalog.$schema).toContain('1.0.json');
  });

  it('warns when minor is newer than 1.0', () => {
    const result = loadCatalog({
      fannyFlow: '1.99',
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
        },
      ],
    });
    expect(result.warning).toMatch(/newer than 1\.0/);
    expect(result.catalog.flows).toHaveLength(1);
  });

  it('rejects malformed fannyFlow', () => {
    const issues = validateCatalog({
      fannyFlow: 'one',
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
        },
      ],
    });
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0]!.path).toBe('fannyFlow');
    expect(issues[0]!.message).toMatch(/major\.minor/);
  });

  it('rejects unsupported major', () => {
    expect(() =>
      loadCatalog({
        fannyFlow: '2.0',
        flows: [
          {
            id: 'main',
            name: 'Main',
            steps: [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
          },
        ],
      }),
    ).toThrow(CatalogValidationError);
  });

  it('ignores unknown extensions namespaces', () => {
    const result = loadCatalog({
      fannyFlow: '1.0',
      extensions: {
        web: { viewport: 'desktop' },
        ios: { bundleId: 'com.example.app' },
      },
      flows: [
        {
          id: 'main',
          name: 'Main',
          extensions: { web: { route: '/home' } },
          steps: [
            {
              id: 'ok',
              name: 'Ok',
              action: 'test.ok',
              extensions: {
                web: { selector: '#ok' },
                android: { resourceId: 'ok' },
              },
            },
          ],
        },
      ],
    });
    expect(result.catalog.extensions?.web).toEqual({ viewport: 'desktop' });
    expect(result.catalog.flows[0]!.extensions?.web).toEqual({
      route: '/home',
    });
    expect(result.catalog.flows[0]!.steps[0]!.extensions?.android).toEqual({
      resourceId: 'ok',
    });
  });

  it('reports path-annotated schema errors', () => {
    const issues = validateCatalog({
      fannyFlow: '1.0',
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'ok', name: 'Ok' }],
        },
      ],
    });
    expect(issues.some((i) => i.path.includes('steps[0]'))).toBe(true);
    expect(issues.some((i) => i.message.includes('action'))).toBe(true);
  });

  it('accepts fractional when.timeoutSeconds', () => {
    const issues = validateCatalog({
      fannyFlow: '1.0',
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'gate',
              name: 'Gate',
              action: 'test.ok',
              when: { visible: { text: 'Ready' }, timeoutSeconds: 0.2 },
            },
          ],
        },
      ],
    });
    expect(issues).toEqual([]);
    const loaded = loadCatalog({
      fannyFlow: '1.0',
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'gate',
              name: 'Gate',
              action: 'test.ok',
              when: { visible: { text: 'Ready' }, timeoutSeconds: 0.2 },
            },
          ],
        },
      ],
    });
    expect(loaded.catalog.flows[0]!.steps[0]!.when?.timeoutSeconds).toBe(0.2);
  });

  it('accepts fractional step and finder timeoutSeconds', () => {
    const catalog = {
      fannyFlow: '1.0',
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'wait',
              name: 'Wait',
              action: 'ui.waitFor',
              timeoutSeconds: 0.2,
              params: { text: 'Ready', timeoutSeconds: 0.2 },
            },
          ],
        },
      ],
    };
    expect(validateCatalog(catalog)).toEqual([]);
    const loaded = loadCatalog(catalog);
    expect(loaded.catalog.flows[0]!.steps[0]!.timeoutSeconds).toBe(0.2);
    expect(loaded.catalog.flows[0]!.steps[0]!.params?.timeoutSeconds).toBe(0.2);
  });

  it('rejects unknown top-level keys', () => {
    const issues = validateCatalog({
      fannyFlow: '1.0',
      flows: [],
      nope: true,
    });
    expect(issues.some((i) => i.message.includes('"nope"'))).toBe(true);
  });

  it('rejects equals: null and notEquals: null', () => {
    const withEquals = validateCatalog({
      fannyFlow: '1.0',
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'bad',
              name: 'Bad',
              action: 'test.ok',
              expect: [{ path: 'status', equals: null }],
            },
          ],
        },
      ],
    });
    expect(
      withEquals.some(
        (i) =>
          i.path.includes('equals') && i.message.toLowerCase().includes('null'),
      ),
    ).toBe(true);

    const withNotEquals = validateCatalog({
      fannyFlow: '1.0',
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'bad',
              name: 'Bad',
              action: 'test.ok',
              expect: [{ path: 'status', notEquals: null }],
            },
          ],
        },
      ],
    });
    expect(
      withNotEquals.some(
        (i) =>
          i.path.includes('notEquals') &&
          i.message.toLowerCase().includes('null'),
      ),
    ).toBe(true);
  });

  it('parses JSON strings', () => {
    const result = loadCatalog(
      JSON.stringify({
        flows: [
          {
            id: 'main',
            name: 'Main',
            steps: [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
          },
        ],
      }),
    );
    expect(result.catalog.flows[0]!.steps[0]!.params).toEqual({});
  });

  it('applies step and flow defaults', () => {
    const { catalog } = loadCatalog({
      flows: [
        {
          id: 'main',
          name: 'Main',
          steps: [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
        },
      ],
    });
    const flow = catalog.flows[0]!;
    expect(flow.description).toBe('');
    expect(flow.domain).toBe('general');
    expect(flow.layer).toBe('mw');
    expect(flow.mutates).toBe(false);
    expect(flow.hidden).toBe(false);
    expect(flow.tags).toEqual([]);
    const step = flow.steps[0]!;
    expect(step.continueOnFail).toBe(false);
    expect(step.alwaysRun).toBe(false);
    expect(step.retry).toBe(0);
    expect(step.require).toEqual([]);
    expect(step.expect).toEqual([]);
  });
});

describe('vendored schema', () => {
  it('exposes the local schema document offline', () => {
    const schema = getVendoredSchema();
    expect(schema.$id).toBe('https://fannyflows.dev/schema/1.0.json');
    expect(
      vendoredBytes.includes(Buffer.from('"title": "Fanny flow catalog 1.0"')),
    ).toBe(true);
  });
});
