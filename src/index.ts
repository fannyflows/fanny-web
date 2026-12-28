/**
 * Fanny Flow Format version this package targets.
 * Spec: https://fannyflows.dev/spec/
 */
export const FANNY_FLOW_FORMAT_VERSION = '1.0' as const;

export type FannyFlowFormatVersion = typeof FANNY_FLOW_FORMAT_VERSION;

/**
 * Options for creating a Fanny Web host stub.
 *
 * Fanny must only be enabled behind a development or feature flag so
 * end users never see it.
 */
export type FannyWebOptions = {
  /**
   * When `false`, the host is inert. Keep this gated in production builds.
   */
  enabled: boolean;
};

/**
 * Placeholder public surface until the flow engine lands.
 */
export type FannyWeb = {
  readonly formatVersion: FannyFlowFormatVersion;
  readonly enabled: boolean;
};

/**
 * Create a minimal Fanny Web host stub.
 *
 * This is a placeholder API; the flow engine will land in later releases.
 */
export function createFannyWeb(options: FannyWebOptions): FannyWeb {
  return {
    formatVersion: FANNY_FLOW_FORMAT_VERSION,
    enabled: options.enabled,
  };
}
