export type Job = {
  id: string;
  title: string;
  subtitle: string;
  dueInDays: number;
  priority: 'low' | 'normal' | 'high';
};

export type InboxMessage = {
  id: string;
  title: string;
  body: string;
};

export const DEMO_EMAIL = 'ada@field.test';
export const DEMO_PASSWORD = 'field-note';

export const SITES = ['Oak St', 'Mill Lane', 'Workshop'] as const;
export const VISIT_SLOTS = ['Morning', 'Afternoon', 'Evening'] as const;

export const DEFAULT_JOBS: Job[] = [
  {
    id: 'pump',
    title: 'Pump check',
    subtitle: '2 Pier',
    dueInDays: 0,
    priority: 'normal',
  },
  {
    id: 'wiring',
    title: 'Wiring',
    subtitle: 'Unit B',
    dueInDays: 1,
    priority: 'normal',
  },
  {
    id: 'filter',
    title: 'Filter swap',
    subtitle: 'Bay 3',
    dueInDays: 2,
    priority: 'normal',
  },
  {
    id: 'lock',
    title: 'Lockset',
    subtitle: '19 Grove',
    dueInDays: -1,
    priority: 'high',
  },
  {
    id: 'boiler',
    title: 'Boiler',
    subtitle: '14 Oak St',
    dueInDays: 0,
    priority: 'high',
  },
  {
    id: 'gutters',
    title: 'Gutters',
    subtitle: '8 Mill Lane',
    dueInDays: 3,
    priority: 'normal',
  },
  {
    id: 'panel',
    title: 'Panel label',
    subtitle: 'Shed',
    dueInDays: -2,
    priority: 'low',
  },
  {
    id: 'valve',
    title: 'Valve seat',
    subtitle: 'Yard',
    dueInDays: 5,
    priority: 'normal',
  },
];

export const DEFAULT_INBOX: InboxMessage[] = [
  {
    id: 'parts',
    title: 'Parts delivery',
    body: 'Pump seal kit arrives at the depot tomorrow.',
  },
  {
    id: 'sla',
    title: 'SLA warning',
    body: 'Lockset at 19 Grove is one day past its due date.',
  },
  {
    id: 'assigned',
    title: 'New job assigned',
    body: 'Boiler at 14 Oak St was moved to your round.',
  },
  {
    id: 'invoice',
    title: 'Invoice approved',
    body: 'Invoice 4471 for Mill Lane was approved by finance.',
  },
];

export function rowKey(job: Job): string {
  return `job${job.id[0]!.toUpperCase()}${job.id.slice(1)}`;
}

export function isOverdue(job: Job): boolean {
  return job.dueInDays < 0;
}

export function isoDate(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

export const HOST_CATALOG = {
  flows: [
    {
      id: 'smoke',
      name: 'Smoke · host',
      layer: 'ui',
      domain: 'general',
      tags: ['smoke', 'p0'],
      description:
        'Host copy of the asset smoke flow. Same id, so it replaces the bundled one and shows the Host badge.',
      steps: [
        { id: 'reset', name: 'Reset board', action: 'app.resetBoard' },
        {
          id: 'sign_in',
          name: 'Sign in',
          action: 'ui.runFlow',
          params: { flowId: 'sign_in' },
        },
        {
          id: 'open_dashboard',
          name: 'Open Dashboard',
          action: 'ui.tap',
          params: { key: 'navDashboard' },
        },
        {
          id: 'read_open',
          name: 'Read open count',
          action: 'ui.readText',
          params: { key: 'metricOpen' },
          extract: { open: 'text' },
          expect: [{ path: 'text', notEmpty: true }],
        },
        {
          id: 'stamp',
          name: 'Stamp the host run',
          action: 'app.stamp',
          params: { label: 'host-smoke' },
          expect: [{ path: 'stamp', contains: 'host-smoke' }],
        },
      ],
    },
    {
      id: 'host_smoke',
      name: 'Host only smoke',
      layer: 'ui',
      domain: 'general',
      tags: ['smoke'],
      description:
        'Only exists in the host catalog: counts jobs, then opens Inbox.',
      steps: [
        {
          id: 'metrics',
          name: 'Read metrics',
          action: 'app.metrics',
          expect: [{ path: 'open', min: 1 }],
        },
        {
          id: 'open_inbox',
          name: 'Open Inbox',
          action: 'ui.tap',
          params: { key: 'navInbox' },
        },
        {
          id: 'wait_count',
          name: 'Wait for the inbox count',
          action: 'ui.waitFor',
          params: { key: 'inboxCount', visible: true },
        },
      ],
    },
  ],
};
