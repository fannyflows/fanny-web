import { describe, expect, it } from 'vitest';
import {
  ExpandError,
  InterpolationError,
  expandFlow,
  loadCatalog,
} from './index.js';

function catalogOf(flows: Parameters<typeof loadCatalog>[0]) {
  return loadCatalog(flows).catalog;
}

describe('expandFlow', () => {
  it('inlines ui.runFlow and prefixes step ids', () => {
    const catalog = catalogOf({
      fannyFlow: '1.0',
      flows: [
        {
          id: 'child',
          name: 'Child',
          hidden: true,
          steps: [
            {
              id: 'greet',
              name: 'Greet',
              action: 'test.echo',
              params: { hello: 'Hi $params.who' },
            },
          ],
        },
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'call',
              name: 'Call',
              action: 'ui.runFlow',
              params: { flowId: 'child', who: 'Ada' },
            },
          ],
        },
      ],
    });

    const expanded = expandFlow(
      catalog.flows.find((f) => f.id === 'main')!,
      catalog,
    );

    expect(expanded.steps).toHaveLength(1);
    expect(expanded.steps[0]!.id).toBe('call__greet');
    expect(expanded.steps[0]!.params.hello).toBe('Hi Ada');
    expect(expanded.steps[0]!.group).toBe('Call');
  });

  it('throws when $params key is missing', () => {
    const catalog = catalogOf({
      flows: [
        {
          id: 'child',
          name: 'Child',
          steps: [
            {
              id: 'tap',
              name: 'Tap',
              action: 'ui.tap',
              params: { key: '$params.localeKey' },
            },
          ],
        },
        {
          id: 'parent',
          name: 'Parent',
          steps: [
            {
              id: 'run',
              name: 'Run',
              action: 'ui.runFlow',
              params: { flowId: 'child' },
            },
          ],
        },
      ],
    });

    expect(() =>
      expandFlow(
        catalog.flows.find((f) => f.id === 'parent')!,
        catalog,
      ),
    ).toThrow(InterpolationError);
  });

  it('detects cycles', () => {
    const catalog = catalogOf({
      flows: [
        {
          id: 'a',
          name: 'A',
          steps: [
            {
              id: 'toB',
              name: 'To B',
              action: 'ui.runFlow',
              params: { flowId: 'b' },
            },
          ],
        },
        {
          id: 'b',
          name: 'B',
          steps: [
            {
              id: 'toA',
              name: 'To A',
              action: 'ui.runFlow',
              params: { flowId: 'a' },
            },
          ],
        },
      ],
    });

    expect(() => expandFlow(catalog.flows[0]!, catalog)).toThrow(ExpandError);
    expect(() => expandFlow(catalog.flows[0]!, catalog)).toThrow(/cycle/);
  });

  it('enforces max depth 5', () => {
    const flows = [];
    for (let i = 0; i < 7; i++) {
      flows.push({
        id: `f${i}`,
        name: `F${i}`,
        steps: [
          i < 6
            ? {
                id: 'next',
                name: 'Next',
                action: 'ui.runFlow',
                params: { flowId: `f${i + 1}` },
              }
            : { id: 'leaf', name: 'Leaf', action: 'test.ok' },
        ],
      });
    }
    const catalog = catalogOf({ flows });
    expect(() => expandFlow(catalog.flows[0]!, catalog)).toThrow(/depth/);
  });

  it('rejects repeat on ui.runFlow', () => {
    const catalog = catalogOf({
      flows: [
        {
          id: 'child',
          name: 'Child',
          steps: [{ id: 'ok', name: 'Ok', action: 'test.ok' }],
        },
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'call',
              name: 'Call',
              action: 'ui.runFlow',
              params: { flowId: 'child' },
              repeat: { times: 2 },
            },
          ],
        },
      ],
    });
    expect(() =>
      expandFlow(
        catalog.flows.find((f) => f.id === 'main')!,
        catalog,
      ),
    ).toThrow(/repeat/);
  });

  it('gates the first inlined step with the caller when + skipGroup', () => {
    const catalog = catalogOf({
      flows: [
        {
          id: 'child',
          name: 'Child',
          steps: [
            { id: 'a', name: 'A', action: 'test.ok' },
            { id: 'b', name: 'B', action: 'test.ok' },
          ],
        },
        {
          id: 'main',
          name: 'Main',
          steps: [
            {
              id: 'call',
              name: 'Call',
              action: 'ui.runFlow',
              params: { flowId: 'child' },
              when: { platform: 'web' },
            },
          ],
        },
      ],
    });
    const expanded = expandFlow(
      catalog.flows.find((f) => f.id === 'main')!,
      catalog,
    );
    expect(expanded.steps[0]!.when).toEqual({
      platform: 'web',
      skipGroup: true,
    });
    expect(expanded.steps[1]!.when).toBeUndefined();
  });

  it('substitutes $params into assertion fields', () => {
    const catalog = catalogOf({
      flows: [
        {
          id: 'child',
          name: 'Child',
          steps: [
            {
              id: 'check',
              name: 'Check',
              action: 'test.noop',
              expect: [
                {
                  path: 'status',
                  oneOf: ['$params.wanted', 'done'],
                  matches: '^$params.wanted$',
                  notEquals: '$params.banned',
                },
              ],
            },
          ],
        },
        {
          id: 'parent',
          name: 'Parent',
          steps: [
            {
              id: 'run',
              name: 'Run',
              action: 'ui.runFlow',
              params: {
                flowId: 'child',
                wanted: 'open',
                banned: 'archived',
              },
            },
          ],
        },
      ],
    });
    const expanded = expandFlow(
      catalog.flows.find((f) => f.id === 'parent')!,
      catalog,
    );
    const rule = expanded.steps[0]!.expect[0]!;
    expect(rule.oneOf).toEqual(['open', 'done']);
    expect(rule.matches).toBe('^open$');
    expect(rule.notEquals).toBe('archived');
  });
});
