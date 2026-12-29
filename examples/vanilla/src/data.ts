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
