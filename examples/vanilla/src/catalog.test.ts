import { afterEach, describe, expect, it } from 'vitest';
import {
  fieldDeskCatalog,
  runAllFlows,
  VENDORED_FLOW_FILES,
} from './catalog.js';
import { state } from './state.js';

describe('Field desk catalogs', () => {
  afterEach(() => {
    state.labHostCatalog = true;
  });

  it('vendors the 22 Flutter flow files', () => {
    expect(VENDORED_FLOW_FILES).toHaveLength(22);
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
