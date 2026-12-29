import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  fieldDeskCatalog,
  runAllFlows,
  VENDORED_FLOW_FILES,
} from './catalog.js';
import { state } from './state.js';

const here = dirname(fileURLToPath(import.meta.url));

describe('Field desk catalogs', () => {
  afterEach(() => {
    state.labHostCatalog = true;
  });

  it('vendors the 22 Flutter flow files', () => {
    expect(VENDORED_FLOW_FILES).toHaveLength(22);
  });

  it('matches the demo-flows lock pin', () => {
    const lock = JSON.parse(
      readFileSync(join(here, '..', 'demo_flows.lock'), 'utf8'),
    ) as {
      version: string;
      commit: string;
      archive_sha256: string;
      files: Record<string, string>;
    };
    expect(lock.version).toBe('v1.0.0');
    expect(lock.commit).toBe('4dd29404ab33dc4cbb1b9c24f4a37178e0a83b3f');
    expect(lock.archive_sha256).toBe(
      'aff327c9ac7d7e73ca1e5c62d78fee0c7243da3cb5732a8c14f5359e304164f8',
    );
    expect(Object.keys(lock.files)).toHaveLength(22);
    for (const [file, digest] of Object.entries(lock.files)) {
      const bytes = readFileSync(join(here, '..', 'flows', 'dev_flows', file));
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(digest);
    }
  });

  it('loads every vendored flow and skips hidden or excluded ids on Run all', () => {
    state.labHostCatalog = false;
    const catalog = fieldDeskCatalog();
    expect(catalog.flows.map((flow) => flow.id).sort()).toEqual(
      [
        'add_job',
        'ask_for_note',
        'audit_overflow',
        'check_in_guest',
        'cucumber_failure_demo',
        'dashboard_metrics',
        'find_job',
        'finish_job',
        'flaky_sync',
        'guided_tour',
        'http_session',
        'i18n_switch',
        'inbox_triage',
        'job_checklist',
        'load_catalog',
        'login_missing',
        'login_wrong',
        'offline_recovery',
        'schedule_visit',
        'sign_in',
        'smoke',
        'theme_tour',
      ].sort(),
    );
    const runAll = runAllFlows(catalog).map((flow) => flow.id);
    expect(runAll).not.toContain('sign_in');
    expect(runAll).not.toContain('add_job');
    expect(runAll).not.toContain('ask_for_note');
    expect(runAll).toContain('smoke');
  });
});
