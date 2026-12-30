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
import { icon } from './icons.js';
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
  { key: 'navDashboard', label: 'nav.dashboard', tab: 0, icon: 'insights' },
  { key: 'navBoard', label: 'nav.board', tab: 1, icon: 'view_kanban' },
  { key: 'navSchedule', label: 'nav.schedule', tab: 2, icon: 'event' },
  { key: 'navInbox', label: 'nav.inbox', tab: 3, icon: 'inbox' },
  { key: 'navSettings', label: 'nav.settings', tab: 4, icon: 'settings' },
] as const;

const PHOTOS: Array<[string, string]> = [
  ['thermostat', 'Gauge'],
  ['plumbing', 'Valve'],
  ['electrical_services', 'Panel'],
  ['handyman', 'Seal'],
  ['water_drop', 'Pressure'],
  ['construction', 'Bracket'],
  ['grid_view', 'Filter'],
  ['verified', 'Sign-off'],
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEK_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

let rootEl: HTMLElement | undefined;
let detailEnterKey = '';
let draggingId: string | null = null;
let dragArmed = false;
let dragTimer: number | undefined;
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
let loginEmail = '';
let loginPassword = '';
let seenResetTick = state.resetTick;
let syncing = false;
let syncError: string | null = null;
let syncedAt: Date | null = null;
let launchBusy = false;
let watchHandler: (() => void) | undefined;
let runnerHandler: (() => void) | undefined;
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
  runnerHandler = handler;
}
export function setBreakFlowHandler(handler: (flowId: string) => void): void {
  breakFlowHandler = handler;
}

export function resolveL10n(key: string): string | undefined {
  return lookup(state.locale, key);
}

/**
 * Immediate "Starting demo…" feedback while Fanny mounts after a first tap.
 * Matches Flutter `DemoLaunchFeedback`: idempotent show, single pill, hide
 * when the HUD is active (and on stop / finish / error / navigation).
 */
export function setLaunchBusy(busy: boolean): void {
  if (launchBusy === busy) return;
  launchBusy = busy;
  notify();
}

export function showLaunchBusy(): void {
  setLaunchBusy(true);
}

export function hideLaunchBusy(): void {
  setLaunchBusy(false);
}

export function isLaunchBusy(): boolean {
  return launchBusy;
}

function wideNav(): boolean {
  return window.innerWidth >= 900;
}

function btn(
  label: string,
  opts: {
    testid?: string;
    variant?: 'primary' | 'secondary' | 'ghost';
    iconName?: string;
    compact?: boolean;
    expand?: boolean;
    disabled?: boolean;
    loading?: boolean;
    extra?: string;
  } = {},
): string {
  const variant = opts.variant ?? 'primary';
  const classes = [
    'btn',
    variant === 'primary' ? '' : variant,
    opts.compact ? 'compact' : '',
    opts.expand ? 'expand' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const busy = Boolean(opts.loading);
  return `<button type="button" class="${classes}" ${
    opts.testid ? `data-testid="${opts.testid}"` : ''
  } ${opts.disabled || busy ? 'disabled' : ''} ${opts.extra ?? ''}>${
    busy
      ? `<span class="spinner btn-spinner" aria-hidden="true"></span>`
      : opts.iconName
        ? icon(opts.iconName, opts.compact ? 15 : 17)
        : ''
  }<span>${esc(label)}</span></button>`;
}

function field(opts: {
  testid: string;
  label: string;
  value?: string;
  type?: string;
  hint?: string;
  autocomplete?: string;
  enterkeyhint?: string;
  suffix?: string;
}): string {
  const input = `<input data-testid="${opts.testid}" type="${opts.type ?? 'text'}" value="${esc(opts.value ?? '')}" placeholder="${esc(opts.hint ?? '')}" ${
    opts.autocomplete ? `autocomplete="${opts.autocomplete}"` : ''
  } ${opts.enterkeyhint ? `enterkeyhint="${opts.enterkeyhint}"` : ''} />`;
  if (opts.suffix) {
    return `<label class="field"><span>${esc(opts.label)}</span><span class="field-suffix">${input}${icon(opts.suffix, 18)}</span></label>`;
  }
  return `<label class="field"><span>${esc(opts.label)}</span>${input}</label>`;
}

function selectField(opts: {
  testid: string;
  label: string;
  value: string;
  options: readonly string[];
}): string {
  return `<label class="field"><span>${esc(opts.label)}</span><select data-testid="${opts.testid}">${opts.options
    .map(
      (option) =>
        `<option ${option === opts.value ? 'selected' : ''}>${esc(option)}</option>`,
    )
    .join('')}</select></label>`;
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
    jobLoad.error = `Bad state: Offline: job ${job.id} could not be loaded`;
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
  hideLaunchBusy();
  history.pushState({ route: 'job', jobId: job.id }, '');
  state.route = { name: 'job', jobId: job.id };
  void loadJob(job);
}

function openSite(): void {
  hideLaunchBusy();
  history.pushState({ route: 'site' }, '');
  state.route = { name: 'site' };
  notify();
}

function goShell(): void {
  hideLaunchBusy();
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
  const star = state.starred.has(job.id) ? icon('star_filled', 14) : '';
  const overdue =
    job.dueInDays < 0
      ? `<span class="chip warning">${icon('warning', 12)}${esc(t('dashboard.overdue'))}</span>`
      : '';
  return `
    <button type="button" class="job-row" data-testid="${key}" data-job="${job.id}" ${prefix ? '' : 'data-draggable="true"'}>
      <span class="job-top">
        <span class="job-id">${esc(job.id.toUpperCase())}</span>
        <span class="job-title">${esc(job.title)}</span>
        ${star}
      </span>
      <span class="job-bottom">
        <span class="job-sub">${esc(job.subtitle)}</span>
        ${overdue}
      </span>
    </button>`;
}

function demoCardVisible(): boolean {
  return isFannyEnabled() && state.demoAvailable && state.pace !== 'fast';
}

function demoCardHtml(): string {
  if (!demoCardVisible()) return '';
  return `<aside class="demo-card" data-testid="demoStartCard">
            <div class="demo-card-head">
              <div>
                <strong>${esc(t('demo.watchTitle'))}</strong>
                <p>${esc(t('demo.watchSubtitle'))}</p>
              </div>
              <button type="button" class="icon-btn" data-testid="demoStartDismiss" aria-label="${esc(t('demo.notNow'))}">${icon('close', 18)}</button>
            </div>
            ${btn(t('demo.watchAction'), {
              testid: 'demoStartWatch',
              iconName: 'play_circle',
              compact: true,
              expand: true,
            })}
            <div class="demo-actions">
              ${btn(t('demo.allFlows'), {
                testid: 'demoStartAllFlows',
                variant: 'secondary',
                iconName: 'play_circle',
                compact: true,
                expand: true,
              })}
              ${btn(t('action.breakApp'), {
                testid: 'demoStartBreak',
                variant: 'secondary',
                iconName: 'warning',
                compact: true,
                expand: true,
              })}
            </div>
          </aside>`;
}

function loginView(): string {
  const showCard = demoCardVisible();
  return `
    <div class="login-wrap">
      <section class="login ${showCard ? 'with-demo' : ''}">
        <h1>${esc(t('app.title'))}</h1>
        <p class="lead">${esc(t('login.fannyLine'))}</p>
        <h2>${esc(t('action.signIn'))}</h2>
        <p class="hint">${esc(t('login.signInHint'))}</p>
        ${field({
          testid: 'emailField',
          label: t('field.email'),
          value: loginEmail,
          type: 'email',
          autocomplete: 'username',
          enterkeyhint: 'next',
        })}
        ${field({
          testid: 'passwordField',
          label: t('field.password'),
          value: loginPassword,
          type: 'password',
          autocomplete: 'current-password',
          enterkeyhint: 'done',
        })}
        ${loginError ? `<p class="error" data-testid="loginError">${esc(loginError)}</p>` : ''}
        ${btn(t('action.signIn'), {
          testid: 'signInButton',
          variant: 'secondary',
          expand: true,
          loading: loginBusy,
        })}
        <p class="creds">${DEMO_EMAIL} / ${DEMO_PASSWORD}</p>
      </section>
    </div>`;
}

function metric(
  key: string,
  label: string,
  value: number,
  caption?: string,
  accented = false,
): string {
  return `<article class="metric ${accented ? 'accented' : ''}">
    <p>${esc(label)}</p>
    <strong data-testid="${key}">${value}</strong>
    ${caption ? `<span class="hint">${esc(caption)}</span>` : ''}
  </article>`;
}

function weekChart(): string {
  const today = new Date();
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const mondayOffset = (day.getDay() + 6) % 7;
  const start = new Date(day);
  start.setDate(day.getDate() - mondayOffset);
  const bars = Array.from({ length: 7 }, () => 0);
  const bucket = (job: Job, asToday = false) => {
    const due = asToday
      ? day
      : new Date(
          day.getFullYear(),
          day.getMonth(),
          day.getDate() + job.dueInDays,
        );
    const index = Math.round((due.getTime() - start.getTime()) / 86400000);
    if (index >= 0 && index < 7) bars[index] += 1;
  };
  for (const job of state.catalog) bucket(job);
  for (const job of state.done) bucket(job, true);
  const peak = Math.max(1, ...bars);
  return `<article class="card">
    <div class="card-title"><h3>${esc(t('dashboard.week'))}</h3></div>
    <div class="week-chart">
      ${bars
        .map((count, index) => {
          const height = count === 0 ? 3 : Math.round(60 * (count / peak));
          return `<div class="week-col ${index === mondayOffset ? 'today' : ''}">
            <div class="week-bar" style="height:${height}px"></div>
            <span>${WEEK_LETTERS[index]}</span>
          </div>`;
        })
        .join('')}
    </div>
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
  const chip = syncing
    ? ''
    : `<span class="chip ${syncError ? 'warning' : 'positive'}">${icon(syncError ? 'warning' : 'done', 12)}${esc(syncError ? t('dashboard.syncFailed') : t('dashboard.synced'))}</span>`;
  return `
    <section class="page">
      <div class="page-head">
        <div>
          <h2>${esc(t('dashboard.today'))}</h2>
          <p class="mono today-date" data-testid="todayLabel">${isoDate(new Date())}</p>
        </div>
        ${btn(t('action.refresh'), {
          testid: 'refreshButton',
          variant: 'secondary',
          iconName: 'refresh',
          compact: true,
          loading: syncing,
        })}
      </div>
      <div class="metrics">
        ${metric('metricOpen', t('dashboard.open'), state.catalog.length)}
        ${metric('metricDone', t('dashboard.done'), state.done.length, undefined, true)}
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
        <div class="card-title"><h3>${esc(t('dashboard.sync'))}</h3>${chip}</div>
        <p class="hint" data-testid="syncStatus">${esc(syncLabel)}</p>
      </article>
      ${weekChart()}
      <h3 class="section-title">${esc(t('dashboard.recent'))}</h3>
      <div class="card list">
        ${
          state.catalog.length === 0
            ? `<div class="empty">${icon('done', 28)}<strong>${esc(t('board.empty'))}</strong></div>`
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
  const width = window.innerWidth;
  const stacked = width < 560;
  const lanes = `
      <div class="lanes ${stacked ? 'stacked' : ''}">
        <div class="lane">
          <div class="lane-head"><strong>${esc(t('board.open'))}</strong><span class="chip">${open.length}</span></div>
          <div class="lane-rule"></div>
          <div class="lane-list" data-testid="laneOpen">
            ${open.length ? open.map((job) => jobRow(job)).join('') : `<div class="lane-empty">${esc(t('board.empty'))}</div>`}
          </div>
        </div>
        <div class="lane accented" data-testid="laneDone">
          <div class="lane-head"><strong>${esc(t('board.done'))}</strong><span class="chip info">${state.done.length}</span></div>
          <div class="lane-rule"></div>
          <div class="lane-list">
            ${state.done.length ? state.done.map((job) => jobRow(job)).join('') : `<div class="lane-empty">${esc(t('board.doneEmpty'))}</div>`}
          </div>
        </div>
      </div>`;
  const form = `<article class="card form">
        ${selectField({
          testid: 'siteField',
          label: t('field.site'),
          value: state.site,
          options: SITES,
        })}
        ${field({
          testid: 'noteField',
          label: t('field.note'),
          value: state.note,
          enterkeyhint: 'done',
        })}
        ${btn(t('action.markDone'), {
          testid: 'doneButton',
          iconName: 'done',
          expand: true,
          disabled: state.done.length === 0,
        })}
        ${
          state.doneLine
            ? `<p class="done-line" data-testid="doneLabel">${esc(state.doneLine)}</p>`
            : `<p class="hint" data-testid="nothingDone">${esc(t('board.nothingDone'))}</p>`
        }
      </article>`;
  return `
    <section class="board">
      <div class="search-row">
        ${field({
          testid: 'searchField',
          label: t('field.search'),
          value: state.search,
          hint: t('field.searchHint'),
          suffix: 'search',
        })}
        ${btn(t('action.site'), {
          testid: 'siteButton',
          variant: 'secondary',
          iconName: 'place',
        })}
      </div>
      <div class="board-body">
        ${width >= 780 ? `${lanes}${form}` : `${form}${lanes}`}
      </div>
    </section>`;
}

function scheduleView(): string {
  const today = new Date();
  const days = Array.from({ length: 8 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() + index);
    const iso = isoDate(date);
    const selected = state.visitDate.trim() === iso;
    const weekday = WEEKDAYS[(date.getDay() + 6) % 7];
    return `<button type="button" class="day ${selected ? 'selected' : ''}" data-testid="day_${index}" data-iso="${iso}">
      <span class="wd">${weekday}</span>
      <span class="iso">${iso}</span>
    </button>`;
  }).join('');
  return `
    <section class="page">
      <h3 class="section-title">${esc(t('schedule.days'))}</h3>
      <div class="day-strip" data-testid="dayStrip">${days}</div>
      ${
        state.bookedVisit
          ? `<article class="card accented"><div class="visit-booked">${icon('event_available', 18)}<p data-testid="visitLabel">${esc(state.bookedVisit)}</p></div></article>`
          : `<article class="card"><p class="hint">${esc(t('schedule.none'))}</p></article>`
      }
      <article class="card form">
        <div class="card-title"><h3>${esc(t('schedule.title'))}</h3></div>
        ${field({
          testid: 'visitDateField',
          label: t('field.visitDate'),
          value: state.visitDate,
          hint: 'YYYY-MM-DD',
          enterkeyhint: 'next',
        })}
        ${selectField({
          testid: 'visitSlotField',
          label: t('field.slot'),
          value: state.visitSlot,
          options: VISIT_SLOTS,
        })}
        ${field({
          testid: 'visitRefField',
          label: t('field.reference'),
          value: state.visitRef,
          hint: 'FD-0000',
          enterkeyhint: 'done',
        })}
        ${btn(t('action.bookVisit'), {
          testid: 'bookVisitButton',
          iconName: 'schedule',
          expand: true,
        })}
      </article>
    </section>`;
}

function inboxView(): string {
  return `
    <section class="page inbox-page">
      <div class="page-head">
        <h2>${esc(t('inbox.title'))} <span class="hint" data-testid="inboxCount">${state.inbox.length}</span></h2>
        ${btn(t('action.archiveAll'), {
          testid: 'archiveAllButton',
          variant: 'secondary',
          iconName: 'archive',
          compact: true,
          disabled: state.inbox.length === 0,
        })}
      </div>
      ${
        state.inbox.length === 0
          ? `<div class="empty" data-testid="inboxEmpty">${icon('inbox', 28)}<strong>${esc(t('inbox.empty'))}</strong><p>${esc(t('inbox.emptyHint'))}</p></div>`
          : `<div class="card list">${state.inbox
              .map(
                (
                  message,
                ) => `<div class="inbox-row" data-testid="inboxRow_${message.id}" aria-label="inboxMessage">
                  ${icon('inbox', 18)}
                  <div class="inbox-copy">
                    <strong>${esc(message.title)}</strong>
                    <p>${esc(message.body)}</p>
                  </div>
                  <button type="button" class="icon-btn" data-testid="archiveRow_${message.id}" aria-label="archiveMessage">${icon('archive', 20)}</button>
                </div>`,
              )
              .join('')}</div>`
      }
    </section>`;
}

function settingsView(): string {
  return `
    <section class="page">
      <h3 class="section-title">${esc(t('settings.language'))}</h3>
      <div class="card row">
        ${btn('English', {
          testid: 'localeEnglish',
          variant: state.locale === 'en' ? 'primary' : 'secondary',
          compact: true,
        })}
        ${btn('Español', {
          testid: 'localeSpanish',
          variant: state.locale === 'es' ? 'primary' : 'secondary',
          compact: true,
        })}
      </div>
      <h3 class="section-title">${esc(t('settings.appearance'))}</h3>
      <div class="card settings-card">
        <label class="switch-row">
          <span>${esc(t('settings.darkMode'))}</span>
          <input class="switch" data-testid="darkModeSwitch" type="checkbox" ${state.darkMode ? 'checked' : ''} />
        </label>
        <div class="rule"></div>
        <div class="pace-row">
          <span>${esc(t('settings.pace'))}<span class="subline">${esc(state.pace)}</span></span>
          <div class="row">
            ${btn('Follow', {
              testid: 'paceFollow',
              variant: state.pace === 'follow' ? 'primary' : 'secondary',
              compact: true,
            })}
            ${btn('Fast', {
              testid: 'paceFast',
              variant: state.pace === 'fast' ? 'primary' : 'secondary',
              compact: true,
            })}
          </div>
        </div>
      </div>
      <h3 class="section-title">${esc(t('settings.lab'))}</h3>
      <p class="hint lab-intro">${esc(t('settings.labIntro'))}</p>
      <div class="card settings-card">
        ${labSwitch('brokenLayoutSwitch', t('settings.brokenLayout'), t('settings.brokenLayoutHint'), state.labBrokenLayout)}
        <div class="rule"></div>
        ${labSwitch('flakySyncSwitch', t('settings.flakySync'), t('settings.flakySyncHint'), state.labFlakySync)}
        <div class="rule"></div>
        ${labSwitch('offlineSwitch', t('settings.offline'), t('settings.offlineHint'), state.labOffline)}
        <div class="rule"></div>
        ${labSwitch('hostCatalogSwitch', t('settings.hostCatalog'), t('settings.hostCatalogHint'), state.labHostCatalog)}
      </div>
      <p class="hint lab-hint">${esc(t('settings.labHint'))}</p>
      ${
        state.labBrokenLayout
          ? `<div class="broken-row" data-testid="brokenRow">${[1, 2, 3, 4, 5]
              .map(
                (n) => `<div class="broken-card">Overflowing card ${n}</div>`,
              )
              .join('')}</div>`
          : ''
      }
      ${btn(t('action.signOut'), {
        testid: 'signOutButton',
        variant: 'secondary',
        expand: true,
      })}
    </section>`;
}

function labSwitch(
  key: string,
  title: string,
  hint: string,
  on: boolean,
): string {
  return `<label class="switch-row">
    <span>${esc(title)}<small>${esc(hint)}</small></span>
    <input class="switch" data-testid="${key}" type="checkbox" ${on ? 'checked' : ''} />
  </label>`;
}

function navButtons(badge: string | null): string {
  return NAV.map((item) => {
    const selected = state.tab === item.tab;
    const count =
      item.key === 'navInbox' && badge
        ? `<span class="nav-badge">${esc(badge)}</span>`
        : '';
    return `<button type="button" class="nav-btn ${selected ? 'active' : ''}" data-testid="${item.key}">
      <span class="nav-ico">${icon(item.icon, wideNav() ? 18 : 20)}${count}</span>
      <span>${esc(t(item.label))}</span>
    </button>`;
  }).join('');
}

function shellView(): string {
  const pages = [
    dashboardView,
    boardView,
    scheduleView,
    inboxView,
    settingsView,
  ];
  const wide = wideNav();
  const badge = state.inbox.length ? `${state.inbox.length}` : null;
  const nav = navButtons(badge);
  return `
    <div class="shell">
      <header class="appbar">
        <div class="brand"><span class="mark">Fd</span><strong>${esc(t('app.title'))}</strong>${wide ? `<span class="sub">${esc(t('app.subtitle'))}</span>` : ''}</div>
        <div class="appbar-actions">
          ${
            isFannyEnabled()
              ? `${btn(
                  wide ? t('action.breakApp') : t('action.breakAppShort'),
                  {
                    testid: 'breakTheAppButton',
                    variant: 'ghost',
                    iconName: 'warning',
                    compact: true,
                  },
                )}
                 ${btn(
                   wide
                     ? t('action.runAutomations')
                     : t('action.runAutomationsShort'),
                   {
                     testid: 'flowsButton',
                     variant: 'ghost',
                     iconName: 'play_circle',
                     compact: true,
                   },
                 )}`
              : ''
          }
        </div>
      </header>
      <div class="shell-body ${wide ? 'wide' : ''}">
        ${wide ? `<nav class="rail">${nav}<p class="signed">${esc(t('common.signedInAs'))} ${DEMO_EMAIL}</p></nav><div class="rail-rule"></div>` : ''}
        <main class="shell-main">${pages[state.tab]!()}</main>
      </div>
      ${wide ? '' : `<nav class="bottom">${nav}</nav>`}
    </div>
    `;
}

function jobView(job: Job): string {
  const load = jobLoad;
  const starred = state.starred.has(job.id);
  let body = '';
  if (!load || load.loading) {
    body = `<div class="loader" data-testid="jobLoader"><div class="spinner"></div><span>${esc(t('job.loading'))}</span></div>`;
  } else if (load.error) {
    body = `<div class="job-error"><div class="empty">${icon('cloud_off', 28)}<strong>${esc(t('job.offline'))}</strong>
      <p>${esc(load.error)}</p>
    </div>
      <p data-testid="jobError">${esc(load.error)}</p>
      ${btn(t('action.retry'), { testid: 'retryButton', iconName: 'refresh' })}
    </div>`;
  } else {
    const allChecked = load.checked.size === load.checklist.length;
    const overview = `
      <article class="card">
        <div class="card-title"><h3>${esc(t('job.checklist'))}</h3><span class="hint" data-testid="checklistProgress">${load.checked.size} / ${load.checklist.length}</span></div>
        ${load.checklist
          .map(
            (item, index) =>
              `<div class="check-row ${load.checked.has(index) ? 'checked' : ''}">${icon(load.checked.has(index) ? 'check_circle' : 'radio_button_unchecked', 18)}<span data-testid="checkItem_${index}">${esc(item)}</span></div>`,
          )
          .join('')}
        <div class="row" style="margin-top:12px">
          ${btn('Check next step', {
            testid: 'nextStepButton',
            variant: 'secondary',
            expand: true,
            disabled: allChecked,
          })}
          ${btn(t('action.complete'), {
            testid: 'completeButton',
            iconName: 'done',
            expand: true,
            disabled: !allChecked || load.completed,
          })}
        </div>
        ${load.completed ? `<p class="job-status" data-testid="jobStatus">${esc(t('job.completed'))}</p>` : ''}
      </article>`;
    const parts = `<article class="card"><div class="card-title"><h3>${esc(t('job.parts'))}</h3></div>${load.parts
      .map(
        (part) =>
          `<div class="part-row"><span>${esc(part)}</span>${btn('Order', { variant: 'ghost', compact: true, extra: `data-order="${esc(part)}"` })}</div>`,
      )
      .join(
        '',
      )}${load.ordered ? `<p class="order-status" data-testid="orderStatus">Ordered: ${esc(load.ordered)}</p>` : ''}</article>`;
    const history = `<article class="card"><div class="card-title"><h3>${esc(t('job.history'))}</h3></div>${load.history
      .map(
        (entry) =>
          `<div class="history-row"><span class="history-dot"></span><span>${esc(entry)}</span></div>`,
      )
      .join('')}</article>`;
    body = `
      <section class="page">
        <article class="card">
          <div class="chip-row">
            <span class="chip info">${icon('place', 12)}${esc(job.subtitle)}</span>
            ${load.completed ? `<span class="chip positive">${icon('done', 12)}${esc(t('job.completed'))}</span>` : ''}
          </div>
          <p data-testid="jobSummary" style="margin-top:8px">${esc(load.summary)}</p>
        </article>
        <div class="segmented">
          <button type="button" data-testid="tabOverview" class="${load.tab === 0 ? 'active' : ''}">${esc(t('job.overview'))}</button>
          <button type="button" data-testid="tabParts" class="${load.tab === 1 ? 'active' : ''}">${esc(t('job.parts'))}</button>
          <button type="button" data-testid="tabHistory" class="${load.tab === 2 ? 'active' : ''}">${esc(t('job.history'))}</button>
        </div>
        ${load.tab === 1 ? parts : load.tab === 2 ? history : overview}
        <h3 class="section-title">${esc(t('job.photos'))}</h3>
        <div class="photos" data-testid="photoStrip">${PHOTOS.map(
          ([glyph, label], index) =>
            `<div class="photo">${icon(glyph, 22)}<strong>${esc(label)}</strong><span>Step ${index + 1}</span></div>`,
        ).join('')}</div>
      </section>`;
  }
  return `
    <div class="shell detail${detailEnterClass(`job:${job.id}`)}">
      <header class="appbar">
        <button type="button" class="icon-btn" data-back aria-label="Back">${icon('arrow_back', 20)}</button>
        <strong class="detail-title" data-testid="jobTitle">${esc(job.title)}</strong>
        <button type="button" class="icon-btn ${starred ? 'selected' : ''}" data-testid="starButton" data-icon="${starred ? 'starFilled' : 'star'}" aria-label="${esc(t('action.star'))}">${icon(starred ? 'star_filled' : 'star_border', 20)}</button>
      </header>
      <main class="shell-main">${body}</main>
    </div>`;
}

function siteView(): string {
  return `
    <div class="shell detail${detailEnterClass('site')}">
      <header class="appbar">
        <button type="button" class="icon-btn" data-back aria-label="Back">${icon('arrow_back', 20)}</button>
        <strong class="detail-title" data-testid="siteTitle">${esc(t('site.title'))}</strong>
      </header>
      <main class="shell-main">
        <section class="page site-page">
          <article class="card form">
            <div class="card-title"><h3>${esc(t('action.addContact'))}</h3></div>
            ${field({
              testid: 'contactNameField',
              label: t('field.contactName'),
            })}
            ${btn(t('action.addContact'), {
              testid: 'addContactButton',
              iconName: 'add',
              expand: true,
            })}
          </article>
          <div class="card list">
            ${
              state.contacts.length === 0
                ? `<div class="empty">${icon('place', 28)}<strong>${esc(t('site.noContacts'))}</strong></div>`
                : state.contacts
                    .map((contact) => {
                      const slug = contact.name
                        .toLowerCase()
                        .replace(/\s+/g, '_');
                      const initial = contact.name.trim()
                        ? contact.name.trim()[0]!.toUpperCase()
                        : '?';
                      return `<div class="contact" data-testid="contactRow_${slug}">
                      <span class="avatar">${esc(initial)}</span>
                      <span class="contact-name" data-testid="contactName_${slug}">${esc(contact.name)}</span>
                      ${contact.isLead ? `<span class="lead-badge" data-testid="leadBadge_${slug}">${esc(t('site.lead'))}</span>` : ''}
                    </div>`;
                    })
                    .join('')
            }
          </div>
        </section>
      </main>
    </div>`;
}

function breakSheet(): string {
  if (!state.breakOpen) return '';
  const phone = window.innerWidth < 600;
  const faultOn =
    state.labBrokenLayout || state.labFlakySync || state.labOffline;
  const fault = (
    key: string,
    title: string,
    hint: string,
    glyph: string,
  ) => `<button type="button" class="fault" data-testid="${key}">
      <span class="fault-ico">${icon(glyph, 18)}</span>
      <span class="fault-copy"><strong>${esc(title)}</strong><span>${esc(hint)}</span></span>
      ${icon('play_arrow', 24)}
    </button>`;
  return `<div class="sheet-backdrop ${phone ? 'sheet-mode' : 'dialog-mode'}" data-close-break>
    <div class="sheet break-sheet" data-testid="breakTheAppSheet" role="dialog">
      ${phone ? '<div class="drag-handle"></div>' : ''}
      <h2>${esc(t('break.title'))}</h2>
      <p class="hint">${esc(t('break.subtitle'))}</p>
      ${fault('breakFaultBrokenLayout', t('break.brokenLayout'), t('break.brokenLayoutHint'), 'warning')}
      ${fault('breakFaultFlakySync', t('break.flakySync'), t('break.flakySyncHint'), 'refresh')}
      ${fault('breakFaultOffline', t('break.offline'), t('break.offlineHint'), 'cloud_off')}
      ${
        faultOn
          ? btn(t('break.reset'), {
              testid: 'breakLabReset',
              variant: 'secondary',
              compact: true,
              expand: true,
            })
          : ''
      }
      <p class="break-footer">${esc(t('break.footer'))}</p>
    </div>
  </div>`;
}

let dialogHtml = '';

function detailEnterClass(key: string): string {
  if (detailEnterKey === key) return '';
  detailEnterKey = key;
  return ' slide-in';
}

function render(): void {
  if (!rootEl) return;
  const active = document.activeElement;
  const focusedId =
    active instanceof HTMLElement ? active.getAttribute('data-testid') : null;
  const selection =
    active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
      ? active.selectionStart
      : null;
  applyChrome();
  if (state.resetTick !== seenResetTick) {
    seenResetTick = state.resetTick;
    loginEmail = '';
    loginPassword = '';
    loginError = '';
    draggingId = null;
    dragArmed = false;
    suppressJobClick = false;
    window.clearTimeout(dragTimer);
  }
  if (!state.signedIn) {
    loginBusy = false;
  }
  const route = state.route;
  let html = '';
  if (!state.signedIn || route.name === 'login') {
    detailEnterKey = '';
    html = loginView();
  } else if (route.name === 'job') {
    const job =
      [...state.catalog, ...state.done].find(
        (item) => item.id === route.jobId,
      ) ?? DEFAULT_FALLBACK(route.jobId);
    html = job ? jobView(job) : shellView();
  } else if (route.name === 'site') html = siteView();
  else {
    detailEnterKey = '';
    html = shellView();
  }
  const launchPill = launchBusy
    ? `<div class="launch-pill" data-testid="demoLaunchBusy">${icon('auto_awesome', 16)}<span>${esc(t('demo.starting'))}</span></div>`
    : '';
  rootEl.innerHTML =
    html + demoCardHtml() + launchPill + breakSheet() + dialogHtml;
  bind();
  if (focusedId) {
    const again = rootEl.querySelector(
      `[data-testid="${focusedId}"]`,
    ) as HTMLElement | null;
    again?.focus();
    if (
      selection != null &&
      (again instanceof HTMLInputElement ||
        again instanceof HTMLTextAreaElement)
    ) {
      again.setSelectionRange(selection, selection);
    }
    again?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function DEFAULT_FALLBACK(id: string): Job | undefined {
  return { id, title: id, subtitle: '', dueInDays: 0, priority: 'normal' };
}

function captureLogin(): void {
  const email = rootEl?.querySelector(
    '[data-testid="emailField"]',
  ) as HTMLInputElement | null;
  const password = rootEl?.querySelector(
    '[data-testid="passwordField"]',
  ) as HTMLInputElement | null;
  if (email) loginEmail = email.value;
  if (password) loginPassword = password.value;
}

function bind(): void {
  if (!rootEl) return;
  const $ = (key: string) =>
    rootEl!.querySelector(`[data-testid="${key}"]`) as HTMLElement | null;

  const email = $('emailField') as HTMLInputElement | null;
  email?.addEventListener('input', () => {
    loginEmail = email.value;
  });
  const password = $('passwordField') as HTMLInputElement | null;
  password?.addEventListener('input', () => {
    loginPassword = password.value;
  });
  email?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    password?.focus();
  });
  password?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    captureLogin();
    void signIn();
  });

  $('signInButton')?.addEventListener('click', () => {
    captureLogin();
    void signIn();
  });
  for (const el of rootEl.querySelectorAll<HTMLElement>(
    '.btn, .icon-btn, .nav-btn, .job-row, .day, .fault, .segmented button, .inbox-row, .contact',
  )) {
    el.addEventListener('pointerdown', (event) => {
      if ((el as HTMLButtonElement).disabled) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--ripple-x', `${event.clientX - rect.left}px`);
      el.style.setProperty('--ripple-y', `${event.clientY - rect.top}px`);
      el.classList.remove('rippling');
      void el.offsetWidth;
      el.classList.add('rippling');
    });
  }
  $('demoStartDismiss')?.addEventListener('click', () => {
    state.demoAvailable = false;
    notify();
  });
  $('demoStartWatch')?.addEventListener('click', () => {
    showLaunchBusy();
    state.demoAvailable = false;
    notify();
    watchHandler?.();
  });
  $('demoStartAllFlows')?.addEventListener('click', () => {
    hideLaunchBusy();
    state.demoAvailable = false;
    notify();
    runnerHandler?.();
  });
  $('demoStartBreak')?.addEventListener('click', () => {
    hideLaunchBusy();
    state.demoAvailable = false;
    state.breakOpen = true;
    history.pushState({ route: 'break' }, '');
    notify();
  });
  $('breakTheAppButton')?.addEventListener('click', () => {
    hideLaunchBusy();
    state.breakOpen = true;
    history.pushState({ route: 'break' }, '');
    notify();
  });
  $('flowsButton')?.addEventListener('click', () => {
    hideLaunchBusy();
    runnerHandler?.();
  });
  rootEl
    .querySelector('[data-close-break]')
    ?.addEventListener('click', (event) => {
      if (event.target !== event.currentTarget) return;
      hideLaunchBusy();
      state.breakOpen = false;
      if (history.state?.route === 'break') history.back();
      else notify();
    });
  $('breakLabReset')?.addEventListener('click', () => {
    hideLaunchBusy();
    state.labBrokenLayout = false;
    state.labFlakySync = false;
    state.labOffline = false;
    state.breakOpen = false;
    if (history.state?.route === 'break') history.back();
    else notify();
  });
  const arm = (
    key: string,
    flowId: string,
    flag: 'broken' | 'flaky' | 'offline',
  ) => {
    $(key)?.addEventListener('click', () => {
      // Flutter `launchBreakAppFault` shows the pill until the HUD mounts.
      showLaunchBusy();
      if (flag === 'broken') state.labBrokenLayout = true;
      if (flag === 'flaky') state.labFlakySync = true;
      if (flag === 'offline') state.labOffline = true;
      state.breakOpen = false;
      if (history.state?.route === 'break') history.back();
      else notify();
      breakFlowHandler?.(flowId);
    });
  };
  arm('breakFaultBrokenLayout', 'audit_overflow', 'broken');
  arm('breakFaultFlakySync', 'flaky_sync', 'flaky');
  arm('breakFaultOffline', 'offline_recovery', 'offline');

  for (const item of NAV) {
    for (const el of rootEl.querySelectorAll(`[data-testid="${item.key}"]`)) {
      el.addEventListener('click', () => {
        hideLaunchBusy();
        state.tab = item.tab;
        notify();
      });
    }
  }

  const search = $('searchField') as HTMLInputElement | null;
  search?.addEventListener('input', () => {
    state.search = search.value;
    notify();
    const again = rootEl?.querySelector(
      '[data-testid="searchField"]',
    ) as HTMLInputElement | null;
    again?.focus();
    again?.setSelectionRange(state.search.length, state.search.length);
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
  note?.addEventListener('focus', () => {
    note.scrollIntoView({ block: 'nearest' });
  });
  $('doneButton')?.addEventListener('click', () => {
    if (state.done.length === 0) return;
    const noteText = state.note.trim();
    const headline = noteText || state.done[0]!.title;
    history.pushState({ route: 'dialog' }, '');
    dialogHtml = `<div class="sheet-backdrop dialog-mode"><div class="sheet confirm-dialog" role="dialog">
      <h2>${esc(t('board.confirmTitle'))}</h2>
      <p>Finish “${esc(headline)}” at ${esc(state.site)} with ${state.done.length} job${state.done.length === 1 ? '' : 's'}?</p>
      <div class="row">
        <button type="button" class="btn secondary" data-dialog-button="secondary">${esc(t('action.cancel'))}</button>
        <button type="button" class="btn" data-dialog-button="primary">${esc(t('action.confirm'))}</button>
      </div>
    </div></div>`;
    notify();
    queueMicrotask(() => {
      rootEl
        ?.querySelector('[data-dialog-button="secondary"]')
        ?.addEventListener('click', () => {
          dialogHtml = '';
          notify();
          if (history.state?.route === 'dialog') history.back();
        });
      rootEl
        ?.querySelector('[data-dialog-button="primary"]')
        ?.addEventListener('click', () => {
          state.doneLine = `Done: ${headline} · ${state.site}`;
          dialogHtml = '';
          notify();
          if (history.state?.route === 'dialog') history.back();
        });
    });
  });

  for (const row of rootEl.querySelectorAll<HTMLElement>('.job-row')) {
    row.addEventListener('click', () => {
      if (suppressJobClick || dragArmed) {
        suppressJobClick = false;
        dragArmed = false;
        draggingId = null;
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
    if (row.dataset.draggable === 'true') bindJobDrag(row);
  }
  bindLaneDrop($('laneDone'));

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
    void import('./catalog.js').then(({ refreshHostCatalog }) =>
      refreshHostCatalog().then(() => notify()),
    );
  });
  $('signOutButton')?.addEventListener('click', () => {
    hideLaunchBusy();
    resetBoard();
  });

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
  visitDate?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    ($('visitRefField') as HTMLInputElement | null)?.focus();
  });
  const slot = $('visitSlotField') as HTMLSelectElement | null;
  slot?.addEventListener('change', () => {
    state.visitSlot = slot.value;
  });
  const visitRef = $('visitRefField') as HTMLInputElement | null;
  visitRef?.addEventListener('input', () => {
    state.visitRef = visitRef.value;
  });
  visitRef?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    $('bookVisitButton')?.click();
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
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const id = button.dataset.testid?.replace('archiveRow_', '');
      if (id) archiveMessage(id);
    });
  }
  for (const row of rootEl.querySelectorAll<HTMLElement>('.inbox-row')) {
    bindInboxSwipe(row);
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

let dragGhost: HTMLElement | null = null;

function clearDragGhost(): void {
  dragGhost?.remove();
  dragGhost = null;
  document
    .querySelector('[data-testid="laneDone"]')
    ?.classList.remove('drop-hover');
}

function bindJobDrag(row: HTMLElement): void {
  row.addEventListener('pointerdown', (event) => {
    if (event.button != null && event.button !== 0) return;
    draggingId = row.dataset.job ?? null;
    dragArmed = false;
    window.clearTimeout(dragTimer);
    const startX = event.clientX;
    const startY = event.clientY;
    dragTimer = window.setTimeout(() => {
      dragArmed = true;
      row.classList.add('dragging');
      clearDragGhost();
      dragGhost = row.cloneNode(true) as HTMLElement;
      dragGhost.classList.add('drag-ghost');
      dragGhost.style.left = `${startX - 40}px`;
      dragGhost.style.top = `${startY - 16}px`;
      document.body.append(dragGhost);
    }, 250);
    const onMove = (move: PointerEvent) => {
      if (!dragArmed) {
        const dx = move.clientX - startX;
        const dy = move.clientY - startY;
        if (dx * dx + dy * dy > 18 * 18) {
          window.clearTimeout(dragTimer);
          draggingId = null;
        }
        return;
      }
      if (!dragGhost) return;
      dragGhost.style.left = `${move.clientX - 40}px`;
      dragGhost.style.top = `${move.clientY - 16}px`;
      const lane = document.querySelector('[data-testid="laneDone"]');
      const hit = document.elementFromPoint(move.clientX, move.clientY);
      lane?.classList.toggle('drop-hover', Boolean(hit && lane.contains(hit)));
    };
    const onUp = (up: PointerEvent) => {
      window.clearTimeout(dragTimer);
      row.classList.remove('dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const lane = document.querySelector('[data-testid="laneDone"]');
      const hit = document.elementFromPoint(up.clientX, up.clientY);
      const overDone = Boolean(dragArmed && lane && hit && lane.contains(hit));
      const job = state.catalog.find((item) => item.id === draggingId);
      clearDragGhost();
      draggingId = null;
      dragArmed = false;
      if (overDone && job) {
        suppressJobClick = true;
        markDone(job);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });
}

function bindLaneDrop(lane: HTMLElement | null): void {
  if (!lane) return;
  lane.addEventListener('pointerenter', () => {
    if (dragArmed) lane.classList.add('drop-hover');
  });
  lane.addEventListener('pointerleave', () => {
    lane.classList.remove('drop-hover');
  });
}

function bindInboxSwipe(row: HTMLElement): void {
  let startX = 0;
  let startY = 0;
  let tracking = false;
  let dx = 0;
  row.addEventListener('pointerdown', (event) => {
    startX = event.clientX;
    startY = event.clientY;
    tracking = true;
    dx = 0;
    row.style.transition = 'none';
  });
  row.addEventListener('pointermove', (event) => {
    if (!tracking) return;
    dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.abs(dx) < Math.abs(dy)) return;
    row.style.transform = `translateX(${dx}px)`;
    row.style.opacity = String(Math.max(0.35, 1 - Math.abs(dx) / 180));
  });
  const settle = (commit: boolean) => {
    row.style.transition = 'transform 180ms ease, opacity 180ms ease';
    if (!commit) {
      row.style.transform = '';
      row.style.opacity = '';
      return;
    }
    const id = row.dataset.testid?.replace('inboxRow_', '');
    row.style.transform = `translateX(${dx < 0 ? -120 : 120}%)`;
    row.style.opacity = '0';
    if (id) archiveMessage(id);
  };
  row.addEventListener('pointerup', (event) => {
    if (!tracking) return;
    tracking = false;
    dx = event.clientX - startX;
    const dy = event.clientY - startY;
    const commit = Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy) * 1.2;
    settle(commit);
  });
  row.addEventListener('pointercancel', () => {
    if (!tracking) return;
    tracking = false;
    settle(false);
  });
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
  const email = loginEmail.trim();
  const password = loginPassword;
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
    if (state.breakOpen || dialogHtml) {
      state.breakOpen = false;
      dialogHtml = '';
      notify();
      return;
    }
    if (state.route.name === 'job' || state.route.name === 'site') goShell();
  });
  const relayout = () => notify();
  window.addEventListener('resize', relayout);
  window.addEventListener('orientationchange', relayout);
  const viewport = window.visualViewport;
  if (viewport) {
    const applyKeyboard = () => {
      const inset = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      document.documentElement.style.setProperty(
        '--keyboard-inset',
        `${inset}px`,
      );
    };
    viewport.addEventListener('resize', applyKeyboard);
    viewport.addEventListener('scroll', applyKeyboard);
    applyKeyboard();
  }
  render();
}
