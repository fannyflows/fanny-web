import type { UiFlowPace } from '../../../src/index.js';
import { DEFAULT_INBOX, DEFAULT_JOBS, type Job } from './data.js';
import type { LocaleCode } from './strings.js';

export type Route =
  | { name: 'login' }
  | { name: 'shell' }
  | { name: 'job'; jobId: string }
  | { name: 'site' };

export type Contact = { name: string; isLead: boolean };

type Listener = () => void;

const listeners = new Set<Listener>();

export const state = {
  signedIn: false,
  darkMode: true,
  locale: 'en' as LocaleCode,
  pace: 'follow' as UiFlowPace,
  tab: 0,
  catalog: DEFAULT_JOBS.map((job) => ({ ...job })),
  done: [] as Job[],
  starred: new Set<string>(),
  inbox: DEFAULT_INBOX.map((message) => ({ ...message })),
  bookedVisit: null as string | null,
  search: '',
  site: 'Oak St',
  note: '',
  doneLine: null as string | null,
  visitDate: '',
  visitSlot: 'Morning',
  visitRef: '',
  contacts: [] as Contact[],
  route: { name: 'login' } as Route,
  demoAvailable: true,
  breakOpen: false,
  labBrokenLayout: false,
  labFlakySync: false,
  labOffline: false,
  labHostCatalog: true,
  syncAttempts: 0,
  resetTick: 0,
};

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notify(): void {
  for (const listener of listeners) listener();
}

export function resetBoard(): void {
  state.signedIn = false;
  state.tab = 0;
  state.catalog = DEFAULT_JOBS.map((job) => ({ ...job }));
  state.done = [];
  state.starred = new Set();
  state.inbox = DEFAULT_INBOX.map((message) => ({ ...message }));
  state.bookedVisit = null;
  state.search = '';
  state.site = 'Oak St';
  state.note = '';
  state.doneLine = null;
  state.visitDate = '';
  state.visitSlot = 'Morning';
  state.visitRef = '';
  state.contacts = [];
  state.route = { name: 'login' };
  state.breakOpen = false;
  state.labBrokenLayout = false;
  state.labFlakySync = false;
  state.labOffline = false;
  state.labHostCatalog = true;
  state.syncAttempts = 0;
  state.resetTick += 1;
  history.replaceState(
    { route: 'login' },
    '',
    location.pathname + location.search,
  );
  notify();
}

export function resetToHome(): void {
  state.tab = 0;
  state.route = state.signedIn ? { name: 'shell' } : { name: 'login' };
  state.breakOpen = false;
  history.replaceState(
    { route: state.route.name },
    '',
    location.pathname + location.search,
  );
  notify();
}

export function markDone(job: Job): void {
  state.catalog = state.catalog.filter((item) => item.id !== job.id);
  state.done = [...state.done.filter((item) => item.id !== job.id), job];
  notify();
}

export function toggleStar(id: string): void {
  const next = new Set(state.starred);
  if (!next.delete(id)) next.add(id);
  state.starred = next;
  notify();
}

export function archiveMessage(id: string): void {
  state.inbox = state.inbox.filter((message) => message.id !== id);
  notify();
}

export function openCount(): number {
  return state.catalog.length;
}

export function doneCount(): number {
  return state.done.length;
}

export function overdueCount(): number {
  return state.catalog.filter((job) => job.dueInDays < 0).length;
}
