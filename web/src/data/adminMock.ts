const fixtureDate = '2026-12-21';
export const adminDates = [fixtureDate, '2026-12-20', '2026-12-19'] as const;
export type AdminDate = typeof adminDates[number];

export const adminPeriods = [
  { value: 'day', label: 'Theo ngày' },
  { value: 'week', label: '7 ngày' },
  { value: 'month', label: '30 ngày' },
] as const;

export type AdminPeriod = typeof adminPeriods[number]['value'];
export type ServiceState = 'active' | 'ready' | 'offline' | 'error';

export interface AdminOverview {
  counts: { total: number; active: number; connections: number; locked: number };
  sessions: { label: string; count: number }[];
  services: { name: string; state: ServiceState }[];
  logs: { action: string; actor: string; time: string; success: boolean }[];
  maintenance: boolean;
  backup: string | null;
}

const dailyCounts = [57, 60, 53, 54, 49, 61, 63, 71, 64, 65, 60, 68, 75, 72, 74, 78, 75, 83, 89, 86, 83, 74, 72, 75, 70, 71];
const weeklyCounts = [51, 69, 63, 77, 72, 84, 86];
const monthlyCounts = [48, 54, 58, 56, 67, 62, 73, 71, 78, 84, 81, 86];

export const mockServices: AdminOverview['services'] = [
  { name: 'Backend chính', state: 'active' },
  { name: 'Backend dự phòng', state: 'active' },
  { name: 'Database', state: 'active' },
  { name: 'WebSocket', state: 'active' },
  { name: 'Object Storage', state: 'active' },
];

const dateFormatter = new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });

export function mockSessions(date: AdminDate, period: AdminPeriod): AdminOverview['sessions'] {
  const counts = { day: dailyCounts, week: weeklyCounts, month: monthlyCounts }[period];
  const end = Date.parse(date);
  const offset = adminDates.indexOf(date) * 4;
  return counts.map((count, index) => {
    const minute = Math.round(index * 1435 / (counts.length - 1));
    const daysAgo = period === 'week'
      ? counts.length - index - 1
      : Math.round(29 * (1 - index / (counts.length - 1)));
    const label = period === 'day'
      ? [Math.floor(minute / 60), minute % 60].map(part => String(part).padStart(2, '0')).join(':')
      : dateFormatter.format(end - daysAgo * 86_400_000);
    return { label, count: count - offset };
  });
}
