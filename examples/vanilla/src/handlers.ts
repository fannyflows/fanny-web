import type { FannyRunner } from '../../../src/index.js';
import { DEFAULT_INBOX, DEFAULT_JOBS, type Job } from './data.js';
import { notify, resetBoard, state } from './state.js';
import type { LocaleCode } from './strings.js';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function curlOf(method: string, url: string, body?: unknown): string {
  const parts = [`curl -X ${method} '${url}'`];
  if (body != null) {
    parts.push(`-H 'content-type: application/json'`);
    parts.push(`-d '${JSON.stringify(body)}'`);
  }
  return parts.join(' ');
}

async function httpCall(params: Record<string, unknown>) {
  const url = String(params.url ?? '');
  const method = String(params.method ?? 'GET').toUpperCase();
  const body = params.body;
  const response = await fetch(url, {
    method,
    headers: body != null ? { 'content-type': 'application/json' } : undefined,
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    parsed = text;
  }
  const record =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  return {
    statusCode: response.status,
    ok: response.ok,
    body: parsed,
    curl: curlOf(method, url, body),
    ...(Array.isArray(parsed) ? { items: parsed } : {}),
    ...record,
  };
}

async function loadProductCatalog() {
  try {
    const response = await fetch('https://dummyjson.com/products?limit=8', {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = (await response.json()) as {
      products?: Array<Record<string, unknown>>;
    };
    const jobs: Job[] = [];
    for (const [index, product] of (body.products ?? []).entries()) {
      const title = String(product.title ?? `Job ${index + 1}`);
      const brand = product.brand ? String(product.brand) : '';
      const category = String(product.category ?? 'catalog');
      jobs.push({
        id: `item${index + 1}`,
        title,
        subtitle: brand || category,
        dueInDays: 0,
        priority: 'normal',
      });
    }
    if (jobs.length === 0) throw new Error('Empty catalog');
    state.catalog = jobs;
    notify();
    return catalogResult(jobs, 'network');
  } catch {
    const fallback = DEFAULT_JOBS.map((job) => ({ ...job }));
    state.catalog = fallback;
    notify();
    return catalogResult(fallback, 'fallback');
  }
}

function catalogResult(jobs: Job[], source: string) {
  return {
    count: jobs.length,
    firstTitle: jobs[0]?.title ?? '',
    source,
    tracks: jobs.map((job) => ({
      id: job.id,
      title: job.title,
      subtitle: job.subtitle,
    })),
  };
}

export async function syncJobs() {
  await delay(450);
  if (state.labOffline) {
    throw new Error('Offline: sync unavailable');
  }
  if (state.labFlakySync) {
    state.syncAttempts += 1;
    if (state.syncAttempts < 3) {
      throw new Error(`Sync failed (attempt ${state.syncAttempts} of 3)`);
    }
  }
  state.syncAttempts = 0;
  return {
    status: 'ok',
    open: state.catalog.length,
    done: state.done.length,
    overdue: state.catalog.filter((job) => job.dueInDays < 0).length,
  };
}

export function registerFieldDeskActions(
  runner: FannyRunner,
  hooks: {
    setPace: (pace: 'follow' | 'fast' | 'demo') => void;
    resetToHome: () => void;
  },
): void {
  runner.registerAction('app.stamp', async (params) => {
    const label = params.label != null ? String(params.label) : 'ok';
    return {
      stamp: `${label}-${Date.now()}`,
      label,
    };
  });
  runner.registerAction('app.suggest', async () => ({
    title: 'Boiler follow-up',
  }));
  runner.registerAction('app.loadCatalog', async () => loadProductCatalog());
  runner.registerAction('app.http', async (params) => httpCall(params));
  runner.registerAction('app.resetBoard', async () => {
    resetBoard();
    await delay(0);
    return { status: 'ok', count: DEFAULT_JOBS.length };
  });
  runner.registerAction('app.metrics', async () => ({
    status: 'ok',
    open: state.catalog.length,
    done: state.done.length,
    overdue: state.catalog.filter((job) => job.dueInDays < 0).length,
    starred: state.starred.size,
    inbox: state.inbox.length,
  }));
  runner.registerAction('app.flakySync', async () => {
    const result = await syncJobs();
    return { ...result, action: 'flakySync' };
  });
  runner.registerAction('app.setLab', async (params) => {
    const flag = String(params.flag ?? '');
    const value = params.value === true || params.value === 'true';
    if (flag === 'brokenLayout') state.labBrokenLayout = value;
    else if (flag === 'flakySync') state.labFlakySync = value;
    else if (flag === 'offline') state.labOffline = value;
    else if (flag === 'hostCatalog') state.labHostCatalog = value;
    else throw new Error(`Unknown lab flag "${flag}"`);
    notify();
    return { status: 'ok', flag, value };
  });
  runner.registerAction('app.seedInbox', async (params) => {
    const raw =
      typeof params.count === 'number' ? params.count : DEFAULT_INBOX.length;
    const count = Math.min(Math.max(raw, 1), DEFAULT_INBOX.length);
    state.inbox = DEFAULT_INBOX.slice(0, count).map((message) => ({
      ...message,
    }));
    notify();
    return { status: 'ok', count: state.inbox.length };
  });
  runner.registerAction('app.setLocale', async (params) => {
    const code = String(params.code ?? 'en');
    if (code !== 'en' && code !== 'es') {
      throw new Error(`Unsupported locale "${code}"`);
    }
    state.locale = code as LocaleCode;
    notify();
    return { status: 'ok', locale: code };
  });
  runner.registerAction('app.setTheme', async (params) => {
    const dark = params.dark === true || params.dark === 'true';
    state.darkMode = dark;
    notify();
    return { status: 'ok', dark };
  });
  runner.registerAction('app.goTo', async (params) => {
    const tab = String(params.tab ?? 'dashboard');
    const index = [
      'dashboard',
      'board',
      'schedule',
      'inbox',
      'settings',
    ].indexOf(tab);
    if (index < 0) throw new Error(`Unknown tab "${tab}"`);
    hooks.resetToHome();
    state.tab = index;
    notify();
    return { status: 'ok', tab, index };
  });
  void hooks.setPace;
}
