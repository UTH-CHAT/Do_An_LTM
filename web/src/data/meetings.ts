import { CURRENT_USER_ID, type AvatarKind } from './mockChat';

/**
 * Cấu hình tên miền email trường UTH (mô phỏng kiểm tra tại Frontend).
 * Lưu ý: Xác thực tài khoản và quyền thật sẽ do Backend UTH xử lý khi tích hợp API.
 */
export const SCHOOL_EMAIL_CONFIG = {
  allowedDomains: ['ut.edu.vn', 'sv.ut.edu.vn'] as readonly string[],
  displayDomain: '@ut.edu.vn',
  simulationNotice:
    'Kiểm tra tài khoản trường và phòng họp video hiện là mô phỏng ở Frontend (Mock Data), chưa kết nối Backend/LiveKit.',
};

export type JoinPolicy = 'direct' | 'approval';
export type MeetingStatus = 'upcoming' | 'live' | 'ended' | 'cancelled';

export interface MeetingParticipant {
  id: string;
  name: string;
  email: string;
  initials: string;
  avatarKind: AvatarKind;
  isHost: boolean;
  muted: boolean;
  cameraOn: boolean;
}

export interface WaitingAttendee {
  id: string;
  name: string;
  email: string;
  initials: string;
  avatarKind: AvatarKind;
  requestedAt: string;
}

export interface MeetingItem {
  id: string;
  code: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  scheduledEndAt?: string;
  hostUserId: string;
  hostName: string;
  hostEmail: string;
  joinPolicy: JoinPolicy;
  invitedUserIds: string[];
  status: MeetingStatus;
  participants: MeetingParticipant[];
  waitingRoom: WaitingAttendee[];
  durationText?: string;
}

export interface MeetingActivityItem {
  id: string;
  actor: string;
  action: string;
  time: string;
  tone: 'live' | 'waiting' | 'schedule' | 'neutral';
}

export const MEETINGS_STORAGE_KEY = 'uth-meet-meetings-v2';

export const MEETING_ROOM_AUTO_REPLIES: { sender: string; text: string }[] = [
  { sender: 'Nguyễn Thị Mai', text: 'Mình thấy rõ slide rồi nhé, bạn tiếp tục phần API giúp nhóm nha!' },
  { sender: 'Trần Quốc Bảo', text: 'Đồng ý phương án này, để mình cập nhật luôn lên nhánh dev/web sau buổi họp.' },
  { sender: 'Nguyễn Thị Mai', text: 'Okela, mình vừa ghi chú lại phần deadline tuần này vào tài liệu chung rồi.' },
  { sender: 'Trần Quốc Bảo', text: 'Nghe rõ lắm, âm thanh bên bạn rất ổn định.' },
];

export const initialMeetingActivities: MeetingActivityItem[] = [
  {
    id: 'act-1',
    actor: 'Lê Hoàng Nam',
    action: 'đang chờ duyệt vào phòng uth-cntt-204',
    time: 'Vừa xong',
    tone: 'waiting',
  },
  {
    id: 'act-2',
    actor: 'Trần Quốc Bảo',
    action: 'vừa tham gia phòng Họp triển khai đồ án Lập trình mạng',
    time: '3 phút trước',
    tone: 'live',
  },
  {
    id: 'act-3',
    actor: 'Trần Minh',
    action: 'đã lên lịch Báo cáo tiến độ NCKH sinh viên',
    time: '15 phút trước',
    tone: 'schedule',
  },
];

export function isValidSchoolEmail(rawEmail: string): boolean {
  const email = rawEmail.trim().toLowerCase();
  const match = /^[^\s@]+@([a-z0-9.-]+\.[a-z]{2,})$/i.exec(email);
  if (!match) return false;
  const domain = match[1];
  return SCHOOL_EMAIL_CONFIG.allowedDomains.some(
    (allowed) => domain === allowed || domain.endsWith(`.${allowed}`),
  );
}

export function generateMeetingCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const part = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `uth-${part(3)}-${part(3)}`;
}

export function buildMeetingLink(code: string): string {
  if (typeof window === 'undefined') return `https://uth-chat.local/chat?meet=${code}`;
  const url = new URL('/chat', window.location.origin);
  url.searchParams.set('meet', code);
  return url.href;
}

export function extractMeetingCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const param = parsed.searchParams.get('meet');
    if (param) return param.trim().toLowerCase();
  } catch {
    // Plain code input
  }
  return trimmed.toLowerCase();
}

function getTodayDateString(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDateStringWithOffsetMinutes(offsetMinutes: number): { date: string; time: string } {
  const target = new Date(Date.now() + offsetMinutes * 60 * 1000);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
}

export function parseMeetingDateTime(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

export function parseMeetingEndDateTime(meeting: Pick<MeetingItem, 'date' | 'startTime' | 'endTime' | 'scheduledEndAt'>): Date {
  if (meeting.scheduledEndAt) return new Date(meeting.scheduledEndAt);
  const startDateTime = parseMeetingDateTime(meeting.date, meeting.startTime);
  const endDateTime = parseMeetingDateTime(meeting.date, meeting.endTime);
  // Handle schedules crossing midnight (e.g. 23:30 -> 00:30)
  if (endDateTime.getTime() <= startDateTime.getTime()) {
    endDateTime.setDate(endDateTime.getDate() + 1);
  }
  return endDateTime;
}

export function isMeetingEnded(meeting: MeetingItem, now: Date): boolean {
  if (meeting.status === 'ended' || meeting.status === 'cancelled') return true;
  const endDateTime = parseMeetingEndDateTime(meeting);
  return now.getTime() >= endDateTime.getTime();
}

export function getMinutesUntilStart(meeting: MeetingItem, now: Date): number {
  const startDateTime = parseMeetingDateTime(meeting.date, meeting.startTime);
  return Math.ceil((startDateTime.getTime() - now.getTime()) / 60000);
}

export interface MeetingReminderState {
  kind: 'upcoming' | 'late';
  minutes: number;
}

export function getMeetingReminderState(
  meeting: MeetingItem,
  now: Date,
): MeetingReminderState | null {
  if (isMeetingEnded(meeting, now)) return null;

  const startDateTime = parseMeetingDateTime(meeting.date, meeting.startTime);
  const endDateTime = parseMeetingEndDateTime(meeting);
  const nowMs = now.getTime();

  // Quá giờ kết thúc đã hẹn -> tuyệt đối không nhắc nữa
  if (nowMs >= endDateTime.getTime()) return null;

  const diffMs = startDateTime.getTime() - nowMs;

  // Sắp tới giờ (còn <= 10 phút)
  if (diffMs > 0 && diffMs <= 10 * 60 * 1000) {
    return {
      kind: 'upcoming',
      minutes: Math.ceil(diffMs / 60000),
    };
  }

  // Đã qua giờ bắt đầu nhưng vẫn trong khung giờ đã hẹn (start <= now < end) -> bị trễ
  if (diffMs <= 0 && nowMs < endDateTime.getTime()) {
    return {
      kind: 'late',
      minutes: Math.max(1, Math.floor(Math.abs(diffMs) / 60000)),
    };
  }

  return null;
}

export function isMeetingInReminderWindow(meeting: MeetingItem, now: Date): boolean {
  return getMeetingReminderState(meeting, now) !== null;
}

const soonStart = getDateStringWithOffsetMinutes(8);
const soonEnd = getDateStringWithOffsetMinutes(68);
const liveStart = getDateStringWithOffsetMinutes(-14);
const liveEnd = getDateStringWithOffsetMinutes(46);

export const initialMeetings: MeetingItem[] = [
  {
    id: 'meet-1',
    code: 'uth-cntt-204',
    title: 'Họp triển khai đồ án Lập trình mạng',
    description: 'Chốt giao diện Frontend Web, phân công API Backend và lịch kiểm thử tuần 2.',
    date: liveStart.date,
    startTime: liveStart.time,
    endTime: liveEnd.time,
    hostUserId: CURRENT_USER_ID,
    hostName: 'Nguyễn Văn A',
    hostEmail: 'sv.uth@ut.edu.vn',
    joinPolicy: 'approval',
    invitedUserIds: ['u-mai', 'u-bao', 'u-khang'],
    status: 'live',
    participants: [
      {
        id: CURRENT_USER_ID,
        name: 'Nguyễn Văn A (Bạn)',
        email: 'sv.uth@ut.edu.vn',
        initials: 'NA',
        avatarKind: 'person-teal',
        isHost: true,
        muted: false,
        cameraOn: false,
      },
      {
        id: 'u-mai',
        name: 'Nguyễn Thị Mai',
        email: 'mai.nt@ut.edu.vn',
        initials: 'TM',
        avatarKind: 'person-pink',
        isHost: false,
        muted: false,
        cameraOn: false,
      },
      {
        id: 'u-bao',
        name: 'Trần Quốc Bảo',
        email: 'bao.tq@ut.edu.vn',
        initials: 'QB',
        avatarKind: 'person-blue',
        isHost: false,
        muted: true,
        cameraOn: false,
      },
    ],
    waitingRoom: [
      {
        id: 'u-nam-wait',
        name: 'Lê Hoàng Nam',
        email: 'nam.lh@ut.edu.vn',
        initials: 'HN',
        avatarKind: 'person-amber',
        requestedAt: 'Vừa xong',
      },
    ],
  },
  {
    id: 'meet-2',
    code: 'uth-nckh-881',
    title: 'Báo cáo tiến độ NCKH sinh viên',
    description: 'Giảng viên hướng dẫn góp ý đề cương và phân công thực nghiệm.',
    date: soonStart.date,
    startTime: soonStart.time,
    endTime: soonEnd.time,
    hostUserId: 'u-minh',
    hostName: 'Trần Minh',
    hostEmail: 'minh.t@ut.edu.vn',
    joinPolicy: 'approval',
    invitedUserIds: [CURRENT_USER_ID, 'u-hoang', 'u-khang'],
    status: 'upcoming',
    participants: [
      {
        id: 'u-minh',
        name: 'Trần Minh',
        email: 'minh.t@ut.edu.vn',
        initials: 'TM',
        avatarKind: 'person-teal',
        isHost: true,
        muted: false,
        cameraOn: false,
      },
      {
        id: 'u-hoang',
        name: 'Lê Hoàng',
        email: 'hoang.l@ut.edu.vn',
        initials: 'LH',
        avatarKind: 'person-amber',
        isHost: false,
        muted: true,
        cameraOn: false,
      },
    ],
    waitingRoom: [],
  },
  {
    id: 'meet-3',
    code: 'uth-clb-502',
    title: 'Họp chuẩn bị UTH Code Camp',
    description: 'Thống nhất đề thi vòng loại và công tác truyền thông.',
    date: getTodayDateString(-1),
    startTime: '19:30',
    endTime: '20:45',
    hostUserId: CURRENT_USER_ID,
    hostName: 'Nguyễn Văn A',
    hostEmail: 'sv.uth@ut.edu.vn',
    joinPolicy: 'direct',
    invitedUserIds: ['u-nam', 'u-duc'],
    status: 'ended',
    durationText: '42 phút',
    participants: [
      {
        id: CURRENT_USER_ID,
        name: 'Nguyễn Văn A (Bạn)',
        email: 'sv.uth@ut.edu.vn',
        initials: 'NA',
        avatarKind: 'person-teal',
        isHost: true,
        muted: false,
        cameraOn: false,
      },
      {
        id: 'u-nam',
        name: 'Huỳnh Hải Nam',
        email: 'nam.hh@ut.edu.vn',
        initials: 'HN',
        avatarKind: 'person-blue',
        isHost: false,
        muted: false,
        cameraOn: false,
      },
    ],
    waitingRoom: [],
  },
];

export function loadMeetings(): MeetingItem[] {
  try {
    const raw = localStorage.getItem(MEETINGS_STORAGE_KEY);
    if (!raw) return initialMeetings;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as MeetingItem[])
      : initialMeetings;
  } catch {
    return initialMeetings;
  }
}
