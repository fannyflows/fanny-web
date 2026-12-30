import type { FannyRunner } from '../../../src/index.js';
import { resolveL10n } from './app.js';
import { registerFieldDeskActions } from './handlers.js';
import { resetToHome } from './state.js';

/**
 * Lets `@fannyflows/web/playwright` register Field desk actions on the injected
 * runner. Loaded only when the Fanny flag is on.
 */
export function installPlaywrightHost(): void {
  window.fannyPlaywrightHost = {
    resolveL10n,
    reset: resetToHome,
    registerActions: (runner: FannyRunner) => {
      registerFieldDeskActions(runner, {
        setPace: () => undefined,
        resetToHome,
      });
    },
  };
}

declare global {
  interface Window {
    fannyPlaywrightHost?: {
      registerActions?: (runner: FannyRunner) => void;
      resolveL10n?: (key: string) => string | undefined;
      reset?: () => void;
    };
  }
}
