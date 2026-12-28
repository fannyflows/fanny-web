/**
 * Fanny Flow Format version helpers.
 * Spec: https://fannyflows.dev/spec/
 */

/** Format version this package targets and fully understands. */
export const FANNY_FLOW_FORMAT_VERSION = '1.0' as const;

export type FannyFlowFormatVersion = typeof FANNY_FLOW_FORMAT_VERSION;

/** Published JSON Schema URL for format 1.0. */
export const FANNY_SCHEMA_URL = 'https://fannyflows.dev/schema/1.0.json';

/** Maximum nesting depth for `ui.runFlow` expansion. */
export const MAX_RUN_FLOW_DEPTH = 5;

const SUPPORTED_MAJOR = 1;
const SUPPORTED_MINOR = 0;

const VERSION_PATTERN = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;

/** Result of reading a catalog's `fannyFlow` field. */
export type FormatVersionInfo = {
  major: number;
  minor: number;
  /** Canonical `major.minor` string. */
  version: string;
  /** Set when the catalog cannot be loaded. */
  error?: string;
  /** Set when minor is newer than this package's supported minor. */
  warning?: string;
};

/**
 * Read and check `fannyFlow` on a decoded catalog object.
 * Missing field means `1.0`.
 */
export function readFormatVersion(
  catalog: Record<string, unknown>,
): FormatVersionInfo {
  if (!Object.prototype.hasOwnProperty.call(catalog, 'fannyFlow')) {
    return { major: 1, minor: 0, version: '1.0' };
  }

  const raw = catalog.fannyFlow;
  const match = typeof raw === 'string' ? VERSION_PATTERN.exec(raw) : null;
  if (!match) {
    const shown = typeof raw === 'string' ? `"${raw}"` : String(raw);
    return {
      major: 0,
      minor: 0,
      version: '0.0',
      error: `"fannyFlow" must be a "major.minor" string such as "${FANNY_FLOW_FORMAT_VERSION}", got ${shown}.`,
    };
  }

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const version = `${major}.${minor}`;

  if (major !== SUPPORTED_MAJOR) {
    return {
      major,
      minor,
      version,
      error: `Unsupported flow format ${version}: this Fanny reads ${SUPPORTED_MAJOR}.x (${FANNY_FLOW_FORMAT_VERSION}).`,
    };
  }

  if (minor > SUPPORTED_MINOR) {
    return {
      major,
      minor,
      version,
      warning: `Flow format ${version} is newer than ${FANNY_FLOW_FORMAT_VERSION}; keys added since then are ignored.`,
    };
  }

  return { major, minor, version };
}
