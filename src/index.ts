/**
 * @fannyflows/web — run Fanny Flow Format 1.0 UI flows inside a web app.
 * Spec: https://fannyflows.dev/spec/
 */

import {
  FANNY_FLOW_FORMAT_VERSION,
  FANNY_SCHEMA_URL,
  MAX_RUN_FLOW_DEPTH,
  readFormatVersion,
  type FannyFlowFormatVersion,
} from './format.js';
import { createRunner } from './runner/runner.js';
import type { FannyRunner } from './runner/runner.js';
import type { CreateRunnerOptions } from './runner/types.js';

export {
  FANNY_FLOW_FORMAT_VERSION,
  FANNY_SCHEMA_URL,
  MAX_RUN_FLOW_DEPTH,
  readFormatVersion,
};
export type { FannyFlowFormatVersion, FormatVersionInfo } from './format.js';

export { loadCatalog, validateCatalog } from './catalog.js';
export type { LoadCatalogResult } from './catalog.js';

export { expandFlow } from './expand.js';
export type { ExpandFlowOptions } from './expand.js';

export {
  interpolate,
  FlowTokenScope,
  resolveValue,
  resolveString,
  resolveText,
  resolveToken,
  tokensIn,
  isWholeToken,
  TOKEN_PATTERN,
} from './interpolate.js';
export type {
  InterpolateScope,
  FlowToken,
  FlowTokenKind,
  FlowTokenValue,
} from './interpolate.js';

export {
  evaluateAssertions,
  evaluateRequire,
  evaluateExpect,
  extractFields,
  applyExtract,
} from './assertions.js';

export { resolvePath } from './path.js';

export { FlowRandom, createRandom, freshSeed, RANDOM_NAMES } from './random.js';
export type { RandomName } from './random.js';

export {
  CatalogValidationError,
  InterpolationError,
  ExpandError,
} from './errors.js';
export type { AssertionFailure } from './errors.js';

export { getVendoredSchema, validateAgainstSchema } from './validate-schema.js';

export {
  DEFAULT_TEST_ID_ATTRIBUTE,
  DEFAULT_WEB_FINDER_CONFIG,
  FLUTTER_ONLY_FINDER_KEYS,
  WEB_MAPPED_ACTIONS,
  WEB_RUNTIME_MAPPING,
  isFlutterOnlyFinderKey,
} from './web.js';
export type { FlutterOnlyFinderKey, WebFinderConfig } from './web.js';

export { toJsonReport, toJunitReport } from './reports.js';
export type { JsonReport, JsonReportRun, JsonReportStep } from './reports.js';
export {
  CUCUMBER_IMPLEMENTATION_VERSION,
  CUCUMBER_PROTOCOL_VERSION,
  cucumberBatchFileName,
  cucumberFileNameFor,
  toCucumberReport,
} from './cucumber-report.js';
export type { CucumberReportOptions } from './cucumber-report.js';
export { exportToPlaywright } from './playwright-export.js';
export type { PlaywrightExportOptions } from './playwright-export.js';

export { createRunner } from './runner/runner.js';
export type { FannyRunner } from './runner/runner.js';

export { createHud } from './hud/hud.js';
export type {
  CreateHudOptions,
  FannyHud,
  HudRecoveryAction,
} from './hud/hud.js';
export type { HudRecorder, RecordedStep } from './hud/recorder.js';
export { createFlowRunnerPage } from './hud/runner-page.js';
export type {
  CreateFlowRunnerPageOptions,
  FlowRunnerListItem,
  FlowRunnerPage,
} from './hud/runner-page.js';

export { demoNarration, isUiFlowPace, paceDelay, paceTimings } from './pace.js';
export type { PaceTimings, UiFlowPace } from './pace.js';

export { createDomDriver, HUMAN_GATED_UI_ACTIONS } from './dom/driver.js';
export type { CreatedDomDriver } from './dom/driver.js';
export type {
  DomDriver,
  DomDriverOptions,
  DomProbeOptions,
} from './dom/types.js';
export { UnsupportedOnWebError } from './dom/unsupported.js';
export type {
  StepOutcome,
  FlowRunStatus,
  StepRunResult,
  FlowRunResult,
  ActionContext,
  ActionHandler,
  RegisterActionOptions,
  ConfirmMutatingAction,
  StepStartEvent,
  StepEndEvent,
  FlowEndEvent,
  RunnerHooks,
  CreateRunnerOptions,
  RunFlowOptions,
} from './runner/types.js';

export type {
  JsonValue,
  FannyExtensions,
  FannyFinder,
  FannyAssertion,
  FannyWhen,
  FannyRepeat,
  FannyStep,
  FannyFlow,
  FannyCatalog,
  CatalogIssue,
} from './types.js';

/**
 * Options for creating a Fanny Web host.
 *
 * Fanny must only be enabled behind a development or feature flag so
 * end users never see it.
 */
export type FannyWebOptions = CreateRunnerOptions;

/**
 * Host for running flows in a web app. Same `enabled` gate as
 * {@link createRunner}.
 */
export type FannyWeb = FannyRunner & {
  readonly formatVersion: FannyFlowFormatVersion;
  readonly enabled: boolean;
};

/**
 * Create a Fanny Web host. Pass `dom: true` (or driver options) to run
 * portable `ui.*` actions against the page.
 *
 * Fanny must only be enabled behind a development or feature flag.
 */
export function createFannyWeb(options: FannyWebOptions): FannyWeb {
  return createRunner(options);
}
