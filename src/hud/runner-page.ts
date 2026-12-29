/**
 * Fanny flow-list page. Shadow DOM, mounted only when `enabled` is true.
 * Mirrors Flutter `FlowRunnerPage`: header, search, Record, filters, list,
 * and Run All.
 */

export type FlowRunnerListItem = {
  id: string;
  name: string;
  description: string;
  domain: string;
  layer: 'ui' | 'mw';
  mutates?: boolean;
  excludeFromRunAll?: boolean;
  hidden?: boolean;
  host?: boolean;
};

export type CreateFlowRunnerPageOptions = {
  enabled: boolean;
  document?: Document;
  flows: () => FlowRunnerListItem[];
  hostLabel?: string;
  onRun: (ids: string[]) => void | Promise<void>;
  onRecord?: () => void;
};

export type FlowRunnerPage = {
  readonly enabled: boolean;
  open(): void;
  close(): void;
  destroy(): void;
};

const HOST_ATTR = 'data-fanny-runner';

const CSS = `
:host {
  position: fixed;
  inset: 0;
  z-index: 40;
}
:host([hidden]) { display: none; }
.page {
  position: absolute; inset: 0;
  display: grid; grid-template-rows: auto auto 1fr auto;
  background: #171717; color: #F5F5F5;
  font: 14px/1.35 Roboto, system-ui, sans-serif;
}
header {
  display: flex; align-items: center; gap: 8px;
  padding: 8px 10px; border-bottom: 1px solid #333;
}
header strong { font-size: 18px; font-weight: 600; flex: 1; }
button, input { font: inherit; color: inherit; }
button {
  border: 0; background: transparent; color: inherit; cursor: pointer;
  border-radius: 6px; padding: 8px 10px;
}
button:disabled { opacity: 0.45; cursor: not-allowed; }
.record { color: #F87171; font-weight: 600; display: inline-flex; gap: 6px; align-items: center; }
.search {
  display: none; gap: 8px; padding: 8px 12px; border-bottom: 1px solid #333;
}
.search.open { display: flex; }
.search input {
  flex: 1; background: #262626; border: 0; border-radius: 6px;
  padding: 8px 10px; outline: none;
}
.filters { display: flex; gap: 6px; overflow-x: auto; padding: 8px 12px; }
.chip {
  border: 1px solid #333; background: #262626; color: #D4D4D4;
  border-radius: 999px; padding: 4px 10px; font-size: 12px; white-space: nowrap;
}
.chip.active { background: #334155; color: #fff; border-color: #334155; }
.list { overflow: auto; }
.row {
  width: 100%; display: flex; gap: 10px; align-items: center;
  text-align: left; padding: 12px 14px; border-bottom: 1px solid #2a2a2a;
  background: transparent; color: inherit;
}
.row .copy { flex: 1; min-width: 0; }
.row strong { display: block; font-size: 14px; }
.row span { display: block; color: #A3A3A3; font-size: 12px; margin-top: 2px; }
.meta { color: #A3A3A3; font-size: 11px; }
footer {
  padding: 10px 12px calc(10px + env(safe-area-inset-bottom));
  border-top: 1px solid #333;
}
.run {
  width: 100%; background: #334155; color: #fff; font-weight: 600;
  padding: 12px; border-radius: 8px;
}
`;

function disabledPage(): FlowRunnerPage {
  return {
    enabled: false,
    open() {},
    close() {},
    destroy() {},
  };
}

export function createFlowRunnerPage(
  options: CreateFlowRunnerPageOptions,
): FlowRunnerPage {
  if (!options.enabled) return disabledPage();

  const doc = options.document ?? document;
  const host = doc.createElement('div');
  host.setAttribute(HOST_ATTR, '');
  host.hidden = true;
  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = CSS;
  const page = doc.createElement('div');
  page.className = 'page';
  page.hidden = true;
  page.innerHTML = `
    <header>
      <button type="button" data-runner-back>Back to app</button>
      <strong>Fanny</strong>
      <button type="button" data-runner-search aria-label="Search flows">Search</button>
      <button type="button" class="record" data-runner-record>Record</button>
    </header>
    <div class="search" data-runner-search-row>
      <input data-runner-query placeholder="Search flows" />
    </div>
    <div>
      <div class="filters" data-runner-filters></div>
      <div class="list" data-runner-list></div>
    </div>
    <footer>
      <button type="button" class="run" data-runner-run-all>Run All (0)</button>
    </footer>`;
  shadow.append(style, page);
  doc.body.append(host);

  let query = '';
  let domain = 'all';
  let layer = 'all';

  const visible = (): FlowRunnerListItem[] => {
    const q = query.trim().toLowerCase();
    return options.flows().filter((flow) => {
      if (flow.hidden) return false;
      if (domain !== 'all' && flow.domain !== domain) return false;
      if (layer !== 'all' && flow.layer !== layer) return false;
      if (!q) return true;
      return (
        flow.name.toLowerCase().includes(q) ||
        flow.id.toLowerCase().includes(q) ||
        flow.domain.toLowerCase().includes(q) ||
        flow.description.toLowerCase().includes(q)
      );
    });
  };

  const runnable = (): FlowRunnerListItem[] => {
    const narrowed = query.trim() !== '' || domain !== 'all' || layer !== 'all';
    return visible().filter((flow) => narrowed || !flow.excludeFromRunAll);
  };

  const render = (): void => {
    const flows = options.flows().filter((flow) => !flow.hidden);
    const domains = ['all', ...new Set(flows.map((flow) => flow.domain))];
    const filters = shadow.querySelector('[data-runner-filters]')!;
    filters.innerHTML = [
      ...domains.map(
        (id) =>
          `<button type="button" class="chip ${domain === id ? 'active' : ''}" data-domain="${id}">${id === 'all' ? 'All' : id}</button>`,
      ),
      `<button type="button" class="chip ${layer === 'ui' ? 'active' : ''}" data-layer="ui">UI</button>`,
      `<button type="button" class="chip ${layer === 'mw' ? 'active' : ''}" data-layer="mw">Network</button>`,
    ].join('');
    const list = shadow.querySelector('[data-runner-list]')!;
    const rows = visible();
    list.innerHTML = rows
      .map((flow) => {
        const tags = [
          flow.layer === 'ui' ? 'UI' : 'Network',
          flow.mutates ? 'Write' : '',
          flow.excludeFromRunAll ? 'Manual' : '',
          flow.host ? (options.hostLabel ?? 'Host') : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return `<button type="button" class="row" data-flow="${flow.id}">
          <span class="copy"><strong>${escapeHtml(flow.name)}</strong><span>${escapeHtml(flow.description)}</span></span>
          <span class="meta">${escapeHtml(tags)}</span>
        </button>`;
      })
      .join('');
    const run = shadow.querySelector(
      '[data-runner-run-all]',
    ) as HTMLButtonElement;
    const count = runnable().length;
    run.textContent = `Run All (${count})`;
    run.disabled = count === 0;
  };

  const open = (): void => {
    host.hidden = false;
    render();
  };
  const close = (): void => {
    host.hidden = true;
  };

  shadow.querySelector('[data-runner-back]')?.addEventListener('click', close);
  shadow
    .querySelector('[data-runner-search]')
    ?.addEventListener('click', () => {
      const row = shadow.querySelector('[data-runner-search-row]');
      row?.classList.toggle('open');
      (
        shadow.querySelector('[data-runner-query]') as HTMLInputElement | null
      )?.focus();
    });
  shadow
    .querySelector('[data-runner-query]')
    ?.addEventListener('input', (event) => {
      query = (event.target as HTMLInputElement).value;
      render();
    });
  shadow
    .querySelector('[data-runner-record]')
    ?.addEventListener('click', () => {
      close();
      options.onRecord?.();
    });
  shadow
    .querySelector('[data-runner-filters]')
    ?.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      const nextDomain = target.getAttribute('data-domain');
      const nextLayer = target.getAttribute('data-layer');
      if (nextDomain) domain = nextDomain;
      if (nextLayer) layer = layer === nextLayer ? 'all' : nextLayer;
      render();
    });
  shadow
    .querySelector('[data-runner-list]')
    ?.addEventListener('click', (event) => {
      const row = (event.target as HTMLElement).closest('[data-flow]');
      const id = row?.getAttribute('data-flow');
      if (!id) return;
      close();
      void options.onRun([id]);
    });
  shadow
    .querySelector('[data-runner-run-all]')
    ?.addEventListener('click', () => {
      const ids = runnable().map((flow) => flow.id);
      if (!ids.length) return;
      close();
      void options.onRun(ids);
    });

  return {
    enabled: true,
    open,
    close,
    destroy() {
      host.remove();
    },
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
