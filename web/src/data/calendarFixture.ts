import type { MeetingItem } from './meetings';
import type { MemberItem } from './mockChat';

export interface CalendarGroup {
  id: string;
  name: string;
  members: MemberItem[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  groupId: string;
  organizerId: string;
  organizerName: string;
  invitees: string[];
  start: string;
  end: string;
  reminder: number;
  remindedAt?: string;
  kind: 'reminder' | 'meeting';
  room?: { id: string; status: 'upcoming' | 'live' | 'ended' };
  cancelled: boolean;
  activity: 'Lời mời sự kiện' | 'Đã cập nhật sự kiện' | 'Đã đổi lịch sự kiện' | 'Đã hủy sự kiện';
}

export const reminderOptions = [
  [0, 'Không nhắc'], [5, '5 phút trước'], [15, '15 phút trước'],
  [30, '30 phút trước'], [60, '1 giờ trước'],
] as const;

export function reminderLabel(minutes: number) {
  return reminderOptions.find(([value]) => value === minutes)?.[1] ?? 'Không nhắc';
}

export function calendarDate(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
}

export function calendarInput(date: Date) {
  return calendarDate(date) + 'T' + date.toTimeString().slice(0, 5);
}

export function calendarTime(value: string) {
  return new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export function eventTime(event: CalendarEvent) {
  if (!event.end) return calendarTime(event.start);
  const end = new Date(event.end);
  const endDate = calendarDate(end) !== calendarDate(new Date(event.start))
    ? ' ' + end.toLocaleDateString('vi-VN') : '';
  return calendarTime(event.start) + ' – ' + calendarTime(event.end) + endDate;
}

export function canViewEvent(event: CalendarEvent, userId: string, groups: CalendarGroup[]) {
  if (!event.groupId) return event.organizerId === userId;
  return groups.some((group) => group.id === event.groupId && group.members.some((member) => member.userId === userId))
    && (event.organizerId === userId || event.invitees.includes(userId));
}

export function eventState(event: CalendarEvent, now: Date) {
  if (event.cancelled) return 'cancelled';
  if (event.kind === 'reminder') return Date.parse(event.start) <= +now ? 'due' : 'pending';
  if (event.room?.status === 'ended') return 'ended';
  if (Date.parse(event.end) <= +now) return event.room?.status === 'live' ? 'ended' : 'expired';
  if (event.room?.status === 'live') return 'live';
  return Date.parse(event.start) <= +now ? 'waiting' : 'upcoming';
}

export const statusLabels: Record<ReturnType<typeof eventState>, string> = {
  cancelled: 'Đã hủy', due: 'Đã đến hạn', pending: 'Sắp đến hạn',
  ended: 'Đã kết thúc', expired: 'Đã qua giờ họp', live: 'Đang diễn ra',
  waiting: 'Đến giờ họp', upcoming: 'Sắp diễn ra',
};

const storageKey ='uth-chat-calendar-fixture-v1';

export function loadCalendarFixture(): CalendarEvent[] {
  if (!import.meta.env.DEV) return [];
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function dueFixtureReminders(events: CalendarEvent[], visibleIds: Set<string>, now: Date) {
  return events.filter((event) => {
    if (!visibleIds.has(event.id) || event.cancelled || !event.reminder || event.remindedAt) return false;
    const start = Date.parse(event.start);
    return +now >= start - event.reminder * 60000 && +now < start;
  });
}

export function saveCalendarFixture(events: CalendarEvent[]) {
  if (!import.meta.env.DEV) throw new Error('Chưa kết nối dịch vụ Lịch.');
  localStorage.setItem(storageKey, JSON.stringify(events));
}

export function fixtureMeeting(event: CalendarEvent): MeetingItem | null {
  if (!event.room || event.cancelled || event.room.status !== 'live') return null;
  const start = calendarInput(new Date(event.start));
  const end = calendarInput(new Date(event.end));
  return {
    id: event.room.id,
    code: event.room.id,
    title: event.title,
    description: event.description,
    date: start.slice(0, 10),
    startTime: start.slice(11),
    endTime: end.slice(11),
    scheduledEndAt: event.end,
    hostUserId: event.organizerId,
    hostName: event.organizerName,
    hostEmail: '',
    joinPolicy: 'direct',
    invitedUserIds: event.invitees,
    status: event.room.status,
    participants: [],
    waitingRoom: [],
  };
}
