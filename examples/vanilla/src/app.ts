import {
  DEMO_EMAIL,
  DEMO_PASSWORD,
  SITES,
  VISIT_SLOTS,
  isoDate,
  rowKey,
  type Job,
} from './data.js';
import { isFannyEnabled } from './fanny-flag.js';
import { syncJobs } from './handlers.js';
import {
  archiveMessage,
  markDone,
  notify,
  resetBoard,
  state,
  subscribe,
  toggleStar,
  type Contact,
} from './state.js';
import { lookup } from './strings.js';

const NAV = [
  { key: 'navDashboard', label: 'nav.dashboard', tab: 0 },
  { key: 'navBoard', label: 'nav.board', tab: 1 },
  { key: 'navSchedule', label: 'nav.schedule', tab: 2 },
  { key: 'navInbox', label: 'nav.inbox', tab: 3 },
  { key: 'navSettings', label: 'nav.settings', tab: 4 },
] as const;

const PHOTOS = [
  'Gauge',
  'Valve',
  'Panel',
  'Seal',
  'Pressure',
  'Bracket',
  'Filter',
  'Sign-off',
];

let rootEl: HTMLElement | undefined;
let draggingId: string | null = null;
let suppressJobClick = false;
let jobLoad:
  | {
      id: string;
      loading: boolean;
      error: string | null;
      summary: string;
      checklist: string[];
      parts: string[];
      history: string[];
      checked: Set<number>;
      completed: boolean;
      ordered: string | null;
      tab: number;
    }
  | undefined;
let loginError = '';
let loginBusy = false;
let syncing = false;
let syncError: string | null = null;
let syncedAt: Date | null = null;
let watchHandler: (() => void) | undefined;
let runAllHandler: (() => void) | undefined;
let breakFlowHandler: ((flowId: string) => void) | undefined;

function t(key: string): string {
  return lookup(state.locale, key) ?? key;
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function applyChrome(): void {
  document.documentElement.dataset.theme = state.darkMode ? 'dark' : 'light';
  document.documentElement.lang = state.locale;
}

export function setWatchHandler(handler: () => void): void {
  watchHandler = handler;
}
export function setRunAllHandler(handler: () => void): void {
  runAllHandler = handler;
}
export function setBreakFlowHandler(handler: (flowId: string) => void): void {
  breakFlowHandler = handler;
}

export function resolveL10n(key: string): string | undefined {
  return lookup(state.locale, key);
}

async function loadJob(job: Job): Promise<void> {
  jobLoad = {
    id: job.id,
    loading: true,
    error: null,
    summary: '',
    checklist: [],
    parts: [],
    history: [],
    checked: new Set(),
    completed: false,
    ordered: null,
    tab: 0,
  };
  notify();
  await new Promise((resolve) => setTimeout(resolve, 700));
  if (!jobLoad || jobLoad.id !== job.id) return;
  if (state.labOffline) {
    jobLoad.loading = false;
    jobLoad.error = `Offline: job ${job.id} could not be loaded`;
    notify();
    return;
  }
  jobLoad.loading = false;
  jobLoad.summary = `${job.title} at ${job.subtitle}. Access through the yard gate, keys at reception.`;
  jobLoad.checklist = ['Isolate supply', 'Replace seal', 'Pressure test'];
  jobLoad.parts = ['Seal kit 24mm', 'Gasket 3/4"', 'Thread tape'];
  jobLoad.history = [
    'Visit logged · parts ordered',
    'Call with site lead',
    'Job created from inbox',
  ];
  notify();
}

function openJob(job: Job): void {
  history.pushState({ route: 'job', jobId: job.id }, '');
  state.route = { name: 'job', jobId: job.id };
  void loadJob(job);
}

function openSite(): void {
  history.pushState({ route: 'site' }, '');
  state.route = { name: 'site' };
  notify();
}

function goShell(): void {
  state.route = state.signedIn ? { name: 'shell' } : { name: 'login' };
  notify();
}

function visibleOpen(): Job[] {
  const query = state.search.trim().toLowerCase();
  if (!query) return state.catalog;
  return state.catalog.filter(
    (job) =>
      job.id.toLowerCase().includes(query) ||
      job.title.toLowerCase().includes(query) ||
      job.subtitle.toLowerCase().includes(query),
  );
}

function jobRow(job: Job, prefix?: string): string {
  const key = prefix ? `${prefix}${job.id}` : rowKey(job);
  const star = state.starred.has(job.id)
    ? `<span data-icon="starFilled" aria-hidden="true">★</span>`
    : '';
  const overdue =
    job.dueInDays < 0
      ? `<span class="chip warn">${esc(t('dashboard.overdue'))}</span>`
      : '';
  return `
    <button type="button" class="job-row" data-testid="${key}" data-job="${job.id}" ${prefix ? '' : 'draggable="true"'}>
      <span class="job-id">${esc(job.id.toUpperCase())}</span>
      <span class="job-title">${esc(job.title)}</span>
      ${star}
      <span class="job-sub">${esc(job.subtitle)}</span>
      ${overdue}
    </button>`;
}

function loginView(): string {
  const showCard =
    isFannyEnabled() && state.demoAvailable && state.pace !== 'fast';
  return `
    <section class="login">
      <h1>${esc(t('app.title'))}</h1>
      <p class="lead">${esc(t('login.fannyLine'))}</p>
      <h2>${esc(t('action.signIn'))}</h2>
      <p class="hint">${esc(t('login.signInHint'))}</p>
      <label>${esc(t('field.email'))}
        <input data-testid="emailField" type="email" autocomplete="username" />
      </label>
      <label>${esc(t('field.password'))}
        <input data-testid="passwordField" type="password" autocomplete="current-password" />
      </label>
      ${loginError ? `<p class="error" data-testid="loginError">${esc(loginError)}</p>` : ''}
      <button data-testid="signInButton" type="button" ${loginBusy ? 'disabled' : ''}>${esc(t('action.signIn'))}</button>
      <p class="creds">${DEMO_EMAIL} / ${DEMO_PASSWORD}</p>
    </section>
    ${
      showCard
        ? `<aside class="demo-card" data-testid="demoStartCard">
            <div class="demo-card-head">
              <div>
                <strong>${esc(t('demo.watchTitle'))}</strong>
                <p>${esc(t('demo.watchSubtitle'))}</p>
              </div>
              <button type="button" class="icon" data-testid="demoStartDismiss" aria-label="${esc(t('demo.notNow'))}">×</button>
            </div>
            <button type="button" data-testid="demoStartWatch">${esc(t('demo.watchAction'))}</button>
            <div class="row">
              <button type="button" class="secondary" data-testid="demoStartAllFlows">${esc(t('demo.allFlows'))}</button>
              <button type="button" class="secondary" data-testid="demoStartBreak">${esc(t('action.breakApp'))}</button>
            </div>
          </aside>`
        : ''
    }`;
}

function metric(
  key: string,
  label: string,
  value: number,
  caption?: string,
): string {
  return `<article class="metric">
    <p>${esc(label)}</p>
    <strong data-testid="${key}">${value}</strong>
    ${caption ? `<span>${esc(caption)}</span>` : ''}
  </article>`;
}

function dashboardView(): string {
  const overdue = state.catalog.filter((job) => job.dueInDays < 0).length;
  const syncLabel = syncing
    ? t('dashboard.syncing')
    : syncError
      ? `${t('dashboard.syncFailed')}: ${syncError}`
      : syncedAt
        ? `${t('dashboard.synced')} · ${String(syncedAt.getHours()).padStart(2, '0')}:${String(syncedAt.getMinutes()).padStart(2, '0')}`
        : t('dashboard.synced');
  return `
    <section class="page">
      <div class="page-head">
        <div>
          <h2>${esc(t('dashboard.today'))}</h2>
          <p class="mono" data-testid="todayLabel">${isoDate(new Date())}</p>
        </div>
        <button type="button" class="secondary" data-testid="refreshButton">${esc(t('action.refresh'))}</button>
      </div>
      <div class="metrics">
        ${metric('metricOpen', t('dashboard.open'), state.catalog.length)}
        ${metric('metricDone', t('dashboard.done'), state.done.length)}
        ${metric(
          'metricOverdue',
          t('dashboard.overdue'),
          overdue,
          overdue === 0
            ? t('dashboard.onTrack')
            : t('dashboard.needsAttention'),
        )}
      </div>
      <article class="card">
        <h3>${esc(t('dashboard.sync'))}</h3>
        <p data-testid="syncStatus">${esc(syncLabel)}</p>
      </article>
      <h3>${esc(t('dashboard.recent'))}</h3>
      <div class="card list">
        ${
          state.catalog.length === 0
            ? `<p>${esc(t('board.empty'))}</p>`
            : state.catalog
                .slice(0, 5)
                .map((job) => jobRow(job, 'todayRow_'))
                .join('')
        }
      </div>
    </section>`;
}

function boardView(): string {
  const open = visibleOpen();
  return `
    <section class="page board">
      <div class="search-row">
        <label>${esc(t('field.search'))}
          <input data-testid="searchField" value="${esc(state.search)}" placeholder="${esc(t('field.searchHint'))}" />
        </label>
        <button type="button" class="secondary" data-testid="siteButton">${esc(t('action.site'))}</button>
      </div>
      <div class="lanes">
        <div class="lane">
          <h3>${esc(t('board.open'))} <span>${open.length}</span></h3>
          <div class="lane-list" data-testid="laneOpen">
            ${open.length ? open.map((job) => jobRow(job)).join('') : `<p>${esc(t('board.empty'))}</p>`}
          </div>
        </div>
        <div class="lane done" data-testid="laneDone">
          <h3>${esc(t('board.done'))} <span>${state.done.length}</span></h3>
          <div class="lane-list">
            ${state.done.length ? state.done.map((job) => jobRow(job)).join('') : `<p>${esc(t('board.doneEmpty'))}</p>`}
          </div>
        </div>
      </div>
      <article class="card form">
        <label>${esc(t('field.site'))}
          <select data-testid="siteField">${SITES.map((site) => `<option ${site === state.site ? 'selected' : ''}>${esc(site)}</option>`).join('')}</select>
        </label>
        <label>${esc(t('field.note'))}
          <input data-testid="noteField" value="${esc(state.note)}" />
        </label>
        <button type="button" data-testid="doneButton" ${state.done.length === 0 ? 'disabled' : ''}>${esc(t('action.markDone'))}</button>
        ${
          state.doneLine
            ? `<p class="done-line" data-testid="doneLabel">${esc(state.doneLine)}</p>`
            : `<p data-testid="nothingDone">${esc(t('board.nothingDone'))}</p>`
        }
      </article>
    </section>`;
}

function scheduleView(): string {
  const today = new Date();
  const days = Array.from({ length: 8 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() + index);
    const iso = isoDate(date);
    return `<button type="button" class="day" data-testid="day_${index}" data-iso="${iso}">
      <span>${date.toLocaleDateString(state.locale, { weekday: 'short' })}</span>
      <span class="mono">${iso}</span>
    </button>`;
  }).join('');
  return `
    <section class="page">
      <h2>${esc(t('schedule.days'))}</h2>
      <div class="day-strip" data-testid="dayStrip">${days}</div>
      ${
        state.bookedVisit
          ? `<p class="card" data-testid="visitLabel">${esc(state.bookedVisit)}</p>`
          : `<p class="hint">${esc(t('schedule.none'))}</p>`
      }
      <article class="card form">
        <h3>${esc(t('schedule.title'))}</h3>
        <label>${esc(t('field.visitDate'))}
          <input data-testid="visitDateField" value="${esc(state.visitDate)}" placeholder="YYYY-MM-DD" />
        </label>
        <label>${esc(t('field.slot'))}
          <select data-testid="visitSlotField">${VISIT_SLOTS.map((slot) => `<option ${slot === state.visitSlot ? 'selected' : ''}>${esc(slot)}</option>`).join('')}</select>
        </label>
        <label>${esc(t('field.reference'))}
          <input data-testid="visitRefField" value="${esc(state.visitRef)}" placeholder="FD-0000" />
        </label>
        <button type="button" data-testid="bookVisitButton">${esc(t('action.bookVisit'))}</button>
      </article>
    </section>`;
}

function inboxView(): string {
  return `
    <section class="page">
      <div class="page-head">
        <h2>${esc(t('inbox.title'))} <span data-testid="inboxCount">${state.inbox.length}</span></h2>
        <button type="button" class="secondary" data-testid="archiveAllButton" ${state.inbox.length ? '' : 'disabled'}>${esc(t('action.archiveAll'))}</button>
      </div>
      ${
        state.inbox.length === 0
          ? `<div data-testid="inboxEmpty"><h3>${esc(t('inbox.empty'))}</h3><p>${esc(t('inbox.emptyHint'))}</p></div>`
          : `<div class="card list">${state.inbox
              .map(
                (
                  message,
                ) => `<div class="inbox-row" data-testid="inboxRow_${message.id}" aria-label="inboxMessage">
                  <div>
                    <strong>${esc(message.title)}</strong>
                    <p>${esc(message.body)}</p>
                  </div>
                  <button type="button" data-testid="archiveRow_${message.id}" aria-label="archiveMessage">${esc(t('action.archive'))}</button>
                </div>`,
              )
              .join('')}</div>`
      }
    </section>`;
}

function settingsView(): string {
  return `
    <section class="page">
      <h3>${esc(t('settings.language'))}</h3>
      <div class="card row">
        <button type="button" data-testid="localeEnglish" class="${state.locale === 'en' ? '' : 'secondary'}">English</button>
        <button type="button" data-testid="localeSpanish" class="${state.locale === 'es' ? '' : 'secondary'}">Español</button>
      </div>
      <h3>${esc(t('settings.appearance'))}</h3>
      <div class="card">
        <label class="switch">
          <span>${esc(t('settings.darkMode'))}</span>
          <input data-testid="darkModeSwitch" type="checkbox" ${state.darkMode ? 'checked' : ''} />
        </label>
        <div class="row">
          <span>${esc(t('settings.pace'))}</span>
          <button type="button" data-testid="paceFollow" class="${state.pace === 'follow' ? '' : 'secondary'}">Follow</button>
          <button type="button" data-testid="paceFast" class="${state.pace === 'fast' ? '' : 'secondary'}">Fast</button>
        </div>
      </div>
      <h3>${esc(t('settings.lab'))}</h3>
      <p class="hint">${esc(t('settings.labIntro'))}</p>
      <div class="card">
        ${labSwitch('brokenLayoutSwitch', t('settings.brokenLayout'), t('settings.brokenLayoutHint'), state.labBrokenLayout)}
        ${labSwitch('flakySyncSwitch', t('settings.flakySync'), t('settings.flakySyncHint'), state.labFlakySync)}
        ${labSwitch('offlineSwitch', t('settings.offline'), t('settings.offlineHint'), state.labOffline)}
        ${labSwitch('hostCatalogSwitch', t('settings.hostCatalog'), t('settings.hostCatalogHint'), state.labHostCatalog)}
      </div>
      <p class="hint">${esc(t('settings.labHint'))}</p>
      ${
        state.labBrokenLayout
          ? `<div class="broken-row" data-testid="brokenRow">${[1, 2, 3, 4, 5]
              .map(
                (n) => `<div class="broken-card">Overflowing card ${n}</div>`,
              )
              .join('')}</div>`
          : ''
      }
      <button type="button" class="secondary" data-testid="signOutButton">${esc(t('action.signOut'))}</button>
    </section>`;
}

function labSwitch(
  key: string,
  title: string,
  hint: string,
  on: boolean,
): string {
  return `<label class="switch">
    <span><strong>${esc(title)}</strong><small>${esc(hint)}</small></span>
    <input data-testid="${key}" type="checkbox" ${on ? 'checked' : ''} />
  </label>`;
}

function shellView(): string {
  const pages = [
    dashboardView,
    boardView,
    scheduleView,
    inboxView,
    settingsView,
  ];
  const wide = window.innerWidth >= 900;
  const nav = NAV.map(
    (
      item,
    ) => `<button type="button" class="nav-btn ${state.tab === item.tab ? 'active' : ''}" data-testid="${item.key}">
      ${esc(t(item.label))}${item.key === 'navInbox' && state.inbox.length ? `<span class="badge">${state.inbox.length}</span>` : ''}
    </button>`,
  ).join('');
  return `
    <div class="shell">
      <header class="appbar">
        <div class="brand"><span class="mark">Fd</span><strong>${esc(t('app.title'))}</strong>${wide ? `<span class="sub">${esc(t('app.subtitle'))}</span>` : ''}</div>
        <div class="appbar-actions">
          ${
            isFannyEnabled()
              ? `<button type="button" class="secondary" data-testid="breakTheAppButton">${esc(wide ? t('action.breakApp') : t('action.breakAppShort'))}</button>
                 <button type="button" class="ghost" data-testid="flowsButton">${esc(wide ? t('action.runAutomations') : t('action.runAutomationsShort'))}</button>`
              : ''
          }
        </div>
      </header>
      <div class="shell-body ${wide ? 'wide' : ''}">
        ${wide ? `<nav class="rail">${nav}<p class="signed">${esc(t('common.signedInAs'))} ${DEMO_EMAIL}</p></nav>` : ''}
        <main class="shell-main">${pages[state.tab]!()}</main>
      </div>
      ${wide ? '' : `<nav class="bottom">${nav}</nav>`}
    </div>`;
}

function jobView(job: Job): string {
  const load = jobLoad;
  const starred = state.starred.has(job.id);
  let body = '';
  if (!load || load.loading) {
    body = `<p data-testid="jobLoader">${esc(t('job.loading'))}</p>`;
  } else if (load.error) {
    body = `<div class="card">
      <h3>${esc(t('job.offline'))}</h3>
      <p data-testid="jobError">${esc(load.error)}</p>
      <button type="button" data-testid="retryButton">${esc(t('action.retry'))}</button>
    </div>`;
  } else {
    const allChecked = load.checked.size === load.checklist.length;
    const overview = `
      <article class="card">
        <div class="row"><span data-testid="checklistProgress">${load.checked.size} / ${load.checklist.length}</span></div>
        ${load.checklist
          .map(
            (item, index) =>
              `<p data-testid="checkItem_${index}" class="${load.checked.has(index) ? 'checked' : ''}">${esc(item)}</p>`,
          )
          .join('')}
        <div class="row">
          <button type="button" class="secondary" data-testid="nextStepButton" ${allChecked ? 'disabled' : ''}>Check next step</button>
          <button type="button" data-testid="completeButton" ${allChecked && !load.completed ? '' : 'disabled'}>${esc(t('action.complete'))}</button>
        </div>
        ${load.completed ? `<p data-testid="jobStatus">${esc(t('job.completed'))}</p>` : ''}
      </article>`;
    const parts = `<article class="card">${load.parts
      .map(
        (part) =>
          `<div class="part-row"><span>${esc(part)}</span><button type="button" class="ghost" data-order="${esc(part)}">Order</button></div>`,
      )
      .join(
        '',
      )}${load.ordered ? `<p data-testid="orderStatus">Ordered: ${esc(load.ordered)}</p>` : ''}</article>`;
    const history = `<article class="card">${load.history.map((entry) => `<p>${esc(entry)}</p>`).join('')}</article>`;
    body = `
      <article class="card"><p data-testid="jobSummary">${esc(load.summary)}</p></article>
      <div class="row">
        <button type="button" data-testid="tabOverview" class="${load.tab === 0 ? '' : 'secondary'}">${esc(t('job.overview'))}</button>
        <button type="button" data-testid="tabParts" class="${load.tab === 1 ? '' : 'secondary'}">${esc(t('job.parts'))}</button>
        <button type="button" data-testid="tabHistory" class="${load.tab === 2 ? '' : 'secondary'}">${esc(t('job.history'))}</button>
      </div>
      ${load.tab === 1 ? parts : load.tab === 2 ? history : overview}
      <h3>${esc(t('job.photos'))}</h3>
      <div class="photos" data-testid="photoStrip">${PHOTOS.map((label, index) => `<div class="photo"><strong>${esc(label)}</strong><span>Step ${index + 1}</span></div>`).join('')}</div>`;
  }
  return `
    <div class="shell">
      <header class="appbar">
        <button type="button" class="ghost" data-back>←</button>
        <strong data-testid="jobTitle">${esc(job.title)}</strong>
        <button type="button" class="icon" data-testid="starButton" data-icon="${starred ? 'starFilled' : 'star'}" aria-label="${esc(t('action.star'))}">${starred ? '★' : '☆'}</button>
      </header>
      <main class="shell-main">${body}</main>
    </div>`;
}

function siteView(): string {
  return `
    <div class="shell">
      <header class="appbar">
        <button type="button" class="ghost" data-back>←</button>
        <strong data-testid="siteTitle">${esc(t('site.title'))}</strong>
      </header>
      <main class="shell-main">
        <article class="card form">
          <label>${esc(t('field.contactName'))}
            <input data-testid="contactNameField" />
          </label>
          <button type="button" data-testid="addContactButton">${esc(t('action.addContact'))}</button>
        </article>
        <div class="card list">
          ${
            state.contacts.length === 0
              ? `<p>${esc(t('site.noContacts'))}</p>`
              : state.contacts
                  .map((contact) => {
                    const slug = contact.name
                      .toLowerCase()
                      .replace(/\s+/g, '_');
                    return `<div class="contact" data-testid="contactRow_${slug}">
                      <span data-testid="contactName_${slug}">${esc(contact.name)}</span>
                      ${contact.isLead ? `<span data-testid="leadBadge_${slug}">${esc(t('site.lead'))}</span>` : ''}
                    </div>`;
                  })
                  .join('')
          }
        </div>
      </main>
    </div>`;
}

function breakSheet(): string {
  if (!state.breakOpen) return '';
  return `<div class="sheet-backdrop">
    <div class="sheet" data-testid="breakTheAppSheet" role="dialog">
      <h2>${esc(t('break.title'))}</h2>
      <p>${esc(t('break.subtitle'))}</p>
      <button type="button" data-testid="breakFaultBrokenLayout">${esc(t('break.brokenLayout'))}</button>
      <button type="button" data-testid="breakFaultFlakySync">${esc(t('break.flakySync'))}</button>
      <button type="button" data-testid="breakFaultOffline">${esc(t('break.offline'))}</button>
      <button type="button" class="secondary" data-testid="breakLabReset">${esc(t('break.reset'))}</button>
      <button type="button" class="ghost" data-close-break>Close</button>
    </div>
  </div>`;
}

let dialogHtml = '';

function render(): void {
  if (!rootEl) return;
  applyChrome();
  if (!state.signedIn) {
    loginBusy = false;
  }
  const route = state.route;
  let html = '';
  if (!state.signedIn || route.name === 'login') html = loginView();
  else if (route.name === 'job') {
    const job =
      [...state.catalog, ...state.done].find(
        (item) => item.id === route.jobId,
      ) ?? DEFAULT_FALLBACK(route.jobId);
    html = job ? jobView(job) : shellView();
  } else if (route.name === 'site') html = siteView();
  else html = shellView();
  rootEl.innerHTML = html + breakSheet() + dialogHtml;
  bind();
}

function DEFAULT_FALLBACK(id: string): Job | undefined {
  return { id, title: id, subtitle: '', dueInDays: 0, priority: 'normal' };
}

function bind(): void {
  if (!rootEl) return;
  const $ = (key: string) =>
    rootEl!.querySelector(`[data-testid="${key}"]`) as HTMLElement | null;

  $('signInButton')?.addEventListener('click', () => {
    void signIn();
  });
  $('demoStartDismiss')?.addEventListener('click', () => {
    state.demoAvailable = false;
    notify();
  });
  $('demoStartWatch')?.addEventListener('click', () => {
    state.demoAvailable = false;
    notify();
    watchHandler?.();
  });
  $('demoStartAllFlows')?.addEventListener('click', () => {
    state.demoAvailable = false;
    notify();
    runAllHandler?.();
  });
  $('demoStartBreak')?.addEventListener('click', () => {
    state.demoAvailable = false;
    state.breakOpen = true;
    notify();
  });
  $('breakTheAppButton')?.addEventListener('click', () => {
    state.breakOpen = true;
    notify();
  });
  $('flowsButton')?.addEventListener('click', () => runAllHandler?.());
  rootEl.querySelector('[data-close-break]')?.addEventListener('click', () => {
    state.breakOpen = false;
    notify();
  });
  $('breakLabReset')?.addEventListener('click', () => {
    state.labBrokenLayout = false;
    state.labFlakySync = false;
    state.labOffline = false;
    notify();
  });
  const arm = (
    key: string,
    flowId: string,
    flag: 'broken' | 'flaky' | 'offline',
  ) => {
    $(key)?.addEventListener('click', () => {
      if (flag === 'broken') state.labBrokenLayout = true;
      if (flag === 'flaky') state.labFlakySync = true;
      if (flag === 'offline') state.labOffline = true;
      state.breakOpen = false;
      notify();
      breakFlowHandler?.(flowId);
    });
  };
  arm('breakFaultBrokenLayout', 'audit_overflow', 'broken');
  arm('breakFaultFlakySync', 'flaky_sync', 'flaky');
  arm('breakFaultOffline', 'offline_recovery', 'offline');

  for (const item of NAV) {
    for (const el of rootEl.querySelectorAll(`[data-testid="${item.key}"]`)) {
      el.addEventListener('click', () => {
        state.tab = item.tab;
        notify();
      });
    }
  }

  const search = $('searchField') as HTMLInputElement | null;
  search?.addEventListener('input', () => {
    state.search = search.value;
    notify();
  });
  $('siteButton')?.addEventListener('click', () => openSite());
  const siteField = $('siteField') as HTMLSelectElement | null;
  siteField?.addEventListener('change', () => {
    state.site = siteField.value;
  });
  const note = $('noteField') as HTMLInputElement | null;
  note?.addEventListener('input', () => {
    state.note = note.value;
  });
  $('doneButton')?.addEventListener('click', () => {
    if (state.done.length === 0) return;
    const noteText = state.note.trim();
    const headline = noteText || state.done[0]!.title;
    dialogHtml = `<div class="sheet-backdrop"><div class="sheet" role="dialog">
      <h2>${esc(t('board.confirmTitle'))}</h2>
      <p>Finish “${esc(headline)}” at ${esc(state.site)} with ${state.done.length} job${state.done.length === 1 ? '' : 's'}?</p>
      <button type="button" class="secondary" data-dialog-button="secondary">${esc(t('action.cancel'))}</button>
      <button type="button" data-dialog-button="primary">${esc(t('action.confirm'))}</button>
    </div></div>`;
    notify();
    queueMicrotask(() => {
      rootEl
        ?.querySelector('[data-dialog-button="secondary"]')
        ?.addEventListener('click', () => {
          dialogHtml = '';
          notify();
        });
      rootEl
        ?.querySelector('[data-dialog-button="primary"]')
        ?.addEventListener('click', () => {
          state.doneLine = `Done: ${headline} · ${state.site}`;
          dialogHtml = '';
          notify();
        });
    });
  });

  for (const row of rootEl.querySelectorAll<HTMLElement>('.job-row')) {
    row.addEventListener('click', () => {
      if (suppressJobClick) {
        suppressJobClick = false;
        return;
      }
      const job = [...state.catalog, ...state.done].find(
        (item) => item.id === row.dataset.job,
      );
      if (job) openJob(job);
    });
    row.addEventListener('dblclick', () => {
      if (row.dataset.job) toggleStar(row.dataset.job);
    });
    row.addEventListener('pointerdown', () => {
      draggingId = row.dataset.job ?? null;
    });
    row.addEventListener('dragstart', (event) => {
      draggingId = row.dataset.job ?? null;
      event.dataTransfer?.setData('text/plain', draggingId ?? '');
    });
  }
  const doneLane = $('laneDone');
  const drop = (jobId: string | null) => {
    const job = state.catalog.find((item) => item.id === jobId);
    if (job) {
      suppressJobClick = true;
      markDone(job);
    }
    draggingId = null;
  };
  doneLane?.addEventListener('pointerup', () => drop(draggingId));
  doneLane?.addEventListener('dragover', (event) => event.preventDefault());
  doneLane?.addEventListener('drop', (event) => {
    event.preventDefault();
    drop(event.dataTransfer?.getData('text/plain') || draggingId);
  });

  $('refreshButton')?.addEventListener('click', () => {
    void (async () => {
      syncing = true;
      syncError = null;
      notify();
      try {
        await syncJobs();
        syncing = false;
        syncedAt = new Date();
      } catch (error) {
        syncing = false;
        syncError = error instanceof Error ? error.message : String(error);
      }
      notify();
    })();
  });

  $('localeEnglish')?.addEventListener('click', () => {
    state.locale = 'en';
    notify();
  });
  $('localeSpanish')?.addEventListener('click', () => {
    state.locale = 'es';
    notify();
  });
  const dark = $('darkModeSwitch') as HTMLInputElement | null;
  dark?.addEventListener('change', () => {
    state.darkMode = dark.checked;
    notify();
  });
  $('paceFollow')?.addEventListener('click', () => {
    state.pace = 'follow';
    notify();
  });
  $('paceFast')?.addEventListener('click', () => {
    state.pace = 'fast';
    notify();
  });
  bindLab('brokenLayoutSwitch', (on) => {
    state.labBrokenLayout = on;
  });
  bindLab('flakySyncSwitch', (on) => {
    state.labFlakySync = on;
  });
  bindLab('offlineSwitch', (on) => {
    state.labOffline = on;
  });
  bindLab('hostCatalogSwitch', (on) => {
    state.labHostCatalog = on;
  });
  $('signOutButton')?.addEventListener('click', () => resetBoard());

  for (const day of rootEl.querySelectorAll<HTMLElement>('.day')) {
    day.addEventListener('click', () => {
      state.visitDate = day.dataset.iso ?? '';
      notify();
    });
  }
  const visitDate = $('visitDateField') as HTMLInputElement | null;
  visitDate?.addEventListener('input', () => {
    state.visitDate = visitDate.value;
  });
  const slot = $('visitSlotField') as HTMLSelectElement | null;
  slot?.addEventListener('change', () => {
    state.visitSlot = slot.value;
  });
  const visitRef = $('visitRefField') as HTMLInputElement | null;
  visitRef?.addEventListener('input', () => {
    state.visitRef = visitRef.value;
  });
  $('bookVisitButton')?.addEventListener('click', () => {
    if (!state.visitDate.trim()) return;
    state.bookedVisit = [
      t('schedule.booked'),
      state.visitDate.trim(),
      state.visitSlot,
      state.visitRef.trim(),
    ]
      .filter(Boolean)
      .join(' · ');
    notify();
  });

  $('archiveAllButton')?.addEventListener('click', () => {
    state.inbox = [];
    notify();
  });
  for (const button of rootEl.querySelectorAll<HTMLElement>(
    '[aria-label="archiveMessage"]',
  )) {
    button.addEventListener('click', () => {
      const id = button.dataset.testid?.replace('archiveRow_', '');
      if (id) archiveMessage(id);
    });
  }

  rootEl
    .querySelector('[data-back]')
    ?.addEventListener('click', () => history.back());
  $('starButton')?.addEventListener('click', () => {
    if (state.route.name === 'job') toggleStar(state.route.jobId);
  });
  $('retryButton')?.addEventListener('click', () => {
    const job = [...state.catalog, ...state.done].find(
      (item) => state.route.name === 'job' && item.id === state.route.jobId,
    );
    if (job) void loadJob(job);
  });
  $('nextStepButton')?.addEventListener('click', () => {
    if (!jobLoad) return;
    for (let i = 0; i < jobLoad.checklist.length; i++) {
      if (!jobLoad.checked.has(i)) {
        jobLoad.checked.add(i);
        break;
      }
    }
    notify();
  });
  $('completeButton')?.addEventListener('click', () => {
    if (!jobLoad) return;
    jobLoad.completed = true;
    notify();
  });
  $('tabOverview')?.addEventListener('click', () => {
    if (jobLoad) {
      jobLoad.tab = 0;
      notify();
    }
  });
  $('tabParts')?.addEventListener('click', () => {
    if (jobLoad) {
      jobLoad.tab = 1;
      notify();
    }
  });
  $('tabHistory')?.addEventListener('click', () => {
    if (jobLoad) {
      jobLoad.tab = 2;
      notify();
    }
  });
  for (const button of rootEl.querySelectorAll<HTMLElement>('[data-order]')) {
    button.addEventListener('click', () => {
      if (jobLoad) {
        jobLoad.ordered = button.dataset.order ?? null;
        notify();
      }
    });
  }

  const contactName = $('contactNameField') as HTMLInputElement | null;
  $('addContactButton')?.addEventListener('click', () => {
    const name = contactName?.value.trim() ?? '';
    if (!name) return;
    state.contacts = [
      ...state.contacts,
      { name, isLead: false } satisfies Contact,
    ];
    notify();
  });
  for (const row of rootEl.querySelectorAll<HTMLElement>('.contact')) {
    let pressedAt = 0;
    const toggle = () => {
      const slug = row.dataset.testid?.replace('contactRow_', '');
      state.contacts = state.contacts.map((contact) => {
        const contactSlug = contact.name.toLowerCase().replace(/\s+/g, '_');
        return contactSlug === slug
          ? { ...contact, isLead: !contact.isLead }
          : contact;
      });
      notify();
    };
    row.addEventListener('pointerdown', () => {
      pressedAt = Date.now();
    });
    row.addEventListener('pointerup', () => {
      if (pressedAt && Date.now() - pressedAt >= 450) toggle();
      pressedAt = 0;
    });
    row.addEventListener('contextmenu', (event) => {
      event.preventDefault();
    });
  }
}

function bindLab(key: string, set: (on: boolean) => void): void {
  const input = rootEl?.querySelector(
    `[data-testid="${key}"]`,
  ) as HTMLInputElement | null;
  input?.addEventListener('change', () => {
    set(input.checked);
    notify();
  });
}

async function signIn(): Promise<void> {
  const email = (
    rootEl?.querySelector(
      '[data-testid="emailField"]',
    ) as HTMLInputElement | null
  )?.value.trim();
  const password = (
    rootEl?.querySelector(
      '[data-testid="passwordField"]',
    ) as HTMLInputElement | null
  )?.value;
  if (!email || !password) {
    loginError = 'Enter your email and password.';
    notify();
    return;
  }
  if (password !== DEMO_PASSWORD) {
    loginError = 'Wrong password.';
    notify();
    return;
  }
  loginError = '';
  loginBusy = true;
  notify();
  await new Promise((resolve) => setTimeout(resolve, 220));
  loginBusy = false;
  state.signedIn = true;
  state.route = { name: 'shell' };
  state.tab = 0;
  notify();
}

export function mountApp(root: HTMLElement): void {
  rootEl = root;
  applyChrome();
  subscribe(render);
  window.addEventListener('popstate', () => {
    if (state.route.name === 'job' || state.route.name === 'site') goShell();
  });
  render();
}
