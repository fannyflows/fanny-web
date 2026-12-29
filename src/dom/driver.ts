import { DEFAULT_TEST_ID_ATTRIBUTE } from '../web.js';
import { createDomHandlers, probeFinder, type ActionEnv } from './actions.js';
import type { ActionHandler } from '../runner/types.js';
import type { DomDriver, DomDriverOptions, DomProbeOptions } from './types.js';

function resolveRoot(root: DomDriverOptions['root']): ParentNode {
  if (root) return root;
  if (typeof document === 'undefined') {
    throw new Error(
      'createDomDriver needs a DOM document (or pass options.root)',
    );
  }
  return document;
}

export type CreatedDomDriver = DomDriver & {
  readonly handlers: Record<string, ActionHandler>;
};

/**
 * Browser DOM driver for portable `ui.*` actions.
 *
 * Enable Fanny only behind a development or feature flag.
 */
export function createDomDriver(
  options: DomDriverOptions = {},
): CreatedDomDriver {
  const testIdAttribute = options.testIdAttribute ?? DEFAULT_TEST_ID_ATTRIBUTE;
  const pollInterval = options.pollInterval ?? 50;
  const defaultTimeout = options.defaultTimeout ?? 15;

  const paceOption = options.pace;
  const env: ActionEnv = {
    getRoot: () => resolveRoot(options.root),
    testIdAttribute,
    pollInterval,
    defaultTimeout,
    getPace: () =>
      typeof paceOption === 'function' ? paceOption() : (paceOption ?? 'fast'),
    paceTimings: options.paceTimings,
    paceGate: options.paceGate,
    resolveL10n: options.resolveL10n,
    confirm: options.confirm,
    ask: options.ask,
    captureScreenshot: options.captureScreenshot,
  };

  const handlers = createDomHandlers(env);

  return {
    testIdAttribute,
    pollInterval,
    defaultTimeout,
    handlers,
    getRoot: env.getRoot,
    probe(finder, probeOptions: DomProbeOptions) {
      return probeFinder(
        env,
        finder,
        probeOptions.expectVisible,
        probeOptions.timeoutSeconds ?? 0,
        probeOptions.signal,
      );
    },
  };
}

export const HUMAN_GATED_UI_ACTIONS = new Set(['ui.confirm', 'ui.ask']);
