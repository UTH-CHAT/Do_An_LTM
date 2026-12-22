import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  ChevronDown,
  Clock,
  Plus,
  Video,
} from 'lucide-react';
import {
  extractMeetingCode,
  getMeetingReminderState,
  isMeetingEnded,
  isValidSchoolEmail,
  SCHOOL_EMAIL_CONFIG,
  type JoinPolicy,
  type MeetingItem,
} from '@/data/meetings';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { MeetingLobbyDialog } from './MeetingLobbyDialog';
import { MeetingRoomModal } from './MeetingRoomModal';
import {
  ScheduleMeetingDialog,
  type ScheduleMeetingFormValues,
} from './ScheduleMeetingDialog';
import { UthMeetLogo } from './UthMeetLogo';

export interface InstantMeetingOptions {
  title: string;
  joinPolicy: JoinPolicy;
}

interface MeetingsPanelProps {
  meetings: MeetingItem[];
  calendarRooms: MeetingItem[];
  /** Calendar meetings that have not ended; roomId is set while the room is live. */
  calendarEntries: { id: string; title: string; start: string; end: string; roomId?: string }[];
  onOpenCalendarEvent: (id: string) => void;
  reminderMeetings: MeetingItem[];
  dismissedReminderIds: Set<string>;
  now: Date;
  userName: string;
  userInitials: string;
  userEmail: string;
  autoOpenCode?: string | null;
  onClearAutoOpenCode?: () => void;
  onDismissReminder: (meetingId: string) => void;
  onCreateInstantMeeting: (options?: InstantMeetingOptions) => MeetingItem;
  onSaveScheduledMeeting: (payload: ScheduleMeetingFormValues, editingId?: string) => void;
  onEnterMeetingLive: (meetingId: string) => void;
  onEndMeetingForAll: (meetingId: string, durationText: string) => void;
  onUpdateJoinPolicy: (meetingId: string, policy: JoinPolicy) => void;
  onApproveAttendee: (meetingId: string, attendeeId: string) => void;
  onRejectAttendee: (meetingId: string, attendeeId: string) => void;
  onSimulateJoinRequest: (meetingId: string) => void;
  onNotify: (message: string) => void;
}

const WEEKDAYS_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

function formatClock(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function formatVietnameseDate(date: Date): string {
  const weekday = WEEKDAYS_VI[date.getDay()];
  return `${weekday}, ${date.getDate()} tháng ${date.getMonth() + 1}, ${date.getFullYear()}`;
}

function getTodayIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

interface UpcomingRow {
  key: string;
  title: string;
  startMs: number;
  timeLabel: string;
  /** Joinable room, if any. Without one the row opens the calendar event. */
  meeting?: MeetingItem;
  calendarEventId?: string;
}

function formatMeetingTimeLabel(
  meeting: Pick<MeetingItem, 'date' | 'startTime' | 'endTime'>,
  todayIso: string,
): string {
  const timeRange = `${meeting.startTime} - ${meeting.endTime}`;
  if (meeting.date === todayIso) {
    return `Hôm nay, ${timeRange}`;
  }
  const [y, m, d] = meeting.date.split('-');
  if (y && m && d) {
    return `${d}/${m}/${y}, ${timeRange}`;
  }
  return `${meeting.date}, ${timeRange}`;
}

export function MeetingsPanel({
  meetings,
  calendarRooms,
  calendarEntries,
  onOpenCalendarEvent,
  reminderMeetings,
  dismissedReminderIds,
  now,
  userName,
  userInitials,
  userEmail,
  autoOpenCode,
  onClearAutoOpenCode,
  onDismissReminder,
  onCreateInstantMeeting,
  onSaveScheduledMeeting,
  onEnterMeetingLive,
  onEndMeetingForAll,
  onUpdateJoinPolicy,
  onApproveAttendee,
  onRejectAttendee,
  onSimulateJoinRequest,
  onNotify,
}: MeetingsPanelProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  // Dialog states
  const [instantOpen, setInstantOpen] = useState(false);
  const [instantTitle, setInstantTitle] = useState('');
  const [instantRequireApproval, setInstantRequireApproval] = useState(false);
  const [instantError, setInstantError] = useState<string | null>(null);

  const [joinOpen, setJoinOpen] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [shareReminderOpen, setShareReminderOpen] = useState(false);

  // Lobby & Room states
  const [lobbyMeetingId, setLobbyMeetingId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<{
    meetingId: string;
    micOn: boolean;
    cameraOn: boolean;
  } | null>(null);

  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  // Close dropdown on click outside or Escape
  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const joinableMeetings = useMemo(() => [...meetings, ...calendarRooms], [meetings, calendarRooms]);

  // Handle ?meet=<code> deep link or "Vào phòng" from reminder bar
  useEffect(() => {
    if (!autoOpenCode) return;
    const found = joinableMeetings.find(
      (m) => m.code.toLowerCase() === autoOpenCode.toLowerCase() && !isMeetingEnded(m, now),
    );
    if (found) {
      setLobbyMeetingId(found.id);
    } else {
      setJoinInput(autoOpenCode);
      setJoinError(`Không tìm thấy phòng họp có mã "${autoOpenCode}".`);
      setJoinOpen(true);
    }
    onClearAutoOpenCode?.();
  }, [autoOpenCode, joinableMeetings, now, onClearAutoOpenCode]);

  const todayIso = getTodayIso(now);
  const todayDayNumber = now.getDate();
  const isSchoolAccount = isValidSchoolEmail(userEmail);

  // Meetings created here plus meetings scheduled in Calendar, soonest first.
  // Calendar entries arrive already filtered to those that have not ended yet.
  const upcomingList = useMemo(() => {
    const rows: UpcomingRow[] = meetings
      .filter((m) => !isMeetingEnded(m, now))
      .map((m) => ({
        key: m.id,
        title: m.title,
        startMs: new Date(`${m.date}T${m.startTime}`).getTime(),
        timeLabel: formatMeetingTimeLabel(m, todayIso),
        meeting: m,
      }));
    for (const entry of calendarEntries) {
      const start = new Date(entry.start);
      const end = new Date(entry.end);
      const room = entry.roomId ? calendarRooms.find((r) => r.id === entry.roomId) : undefined;
      rows.push({
        key: `calendar-${entry.id}`,
        title: entry.title,
        startMs: start.getTime(),
        timeLabel: formatMeetingTimeLabel(
          { date: getTodayIso(start), startTime: formatClock(start), endTime: formatClock(end) },
          todayIso,
        ),
        meeting: room,
        calendarEventId: entry.id,
      });
    }
    return rows.sort((a, b) => a.startMs - b.startMs);
  }, [meetings, calendarEntries, calendarRooms, now, todayIso]);

  const visibleReminders = useMemo(
    () =>
      reminderMeetings.filter(
        (m) => !dismissedReminderIds.has(m.id) && activeRoom?.meetingId !== m.id,
      ),
    [reminderMeetings, dismissedReminderIds, activeRoom?.meetingId],
  );

  const lobbyMeeting = useMemo(
    () => joinableMeetings.find((m) => m.id === lobbyMeetingId && (!m.scheduledEndAt || !isMeetingEnded(m, now))) ?? null,
    [joinableMeetings, lobbyMeetingId, now],
  );

  const roomMeeting = useMemo(
    () => (activeRoom ? joinableMeetings.find((m) => m.id === activeRoom.meetingId) ?? null : null),
    [joinableMeetings, activeRoom],
  );

  const copyLink = (link: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(link).catch(() => {});
    }
    onNotify('Đã sao chép liên kết cuộc họp.');
  };

  const openInstantDialog = () => {
    setMenuOpen(false);
    setInstantTitle('');
    setInstantRequireApproval(false);
    setInstantError(
      isSchoolAccount
        ? null
        : `Chỉ tài khoản ${SCHOOL_EMAIL_CONFIG.displayDomain} được tạo phòng họp.`,
    );
    setInstantOpen(true);
  };

  const openJoinDialog = () => {
    setMenuOpen(false);
    setJoinInput('');
    setJoinError(null);
    setJoinOpen(true);
  };

  const openScheduleDialog = () => {
    setMenuOpen(false);
    if (!isSchoolAccount) {
      onNotify(`Chỉ tài khoản ${SCHOOL_EMAIL_CONFIG.displayDomain} được hẹn lịch họp.`);
      return;
    }
    setScheduleOpen(true);
  };

  const handleInstantSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isSchoolAccount) {
      setInstantError(`Chỉ tài khoản ${SCHOOL_EMAIL_CONFIG.displayDomain} được tạo phòng họp.`);
      return;
    }
    const title = instantTitle.trim() || `Phòng họp của ${userName}`;
    const created = onCreateInstantMeeting({
      title,
      joinPolicy: instantRequireApproval ? 'approval' : 'direct',
    });
    setInstantOpen(false);
    setLobbyMeetingId(created.id);
  };

  const handleJoinSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isSchoolAccount) {
      setJoinError(`Chỉ tài khoản ${SCHOOL_EMAIL_CONFIG.displayDomain} được vào phòng họp.`);
      return;
    }
    const code = extractMeetingCode(joinInput);
    if (!code) {
      setJoinError('Vui lòng nhập mã phòng hoặc dán liên kết.');
      return;
    }
    const found = joinableMeetings.find((m) => m.code.toLowerCase() === code);
    if (!found) {
      setJoinError(`Không tìm thấy phòng họp có mã "${code}".`);
      return;
    }
    if (isMeetingEnded(found, now)) {
      setJoinError('Buổi họp này đã kết thúc.');
      return;
    }
    setJoinError(null);
    setJoinOpen(false);
    setLobbyMeetingId(found.id);
  };

  const handleEnterMeetingClick = (meeting: MeetingItem) => {
    if (!isSchoolAccount) {
      onNotify(`Chỉ tài khoản ${SCHOOL_EMAIL_CONFIG.displayDomain} được vào phòng họp.`);
      return;
    }
    if (isMeetingEnded(meeting, now)) {
      onNotify('Buổi họp này đã kết thúc.');
      return;
    }
    setLobbyMeetingId(meeting.id);
  };

  const handleEnterRoom = (
    meeting: MeetingItem,
    options: { micOn: boolean; cameraOn: boolean; email: string },
  ) => {
    if (meeting.scheduledEndAt && isMeetingEnded(meeting, new Date())) {
      setLobbyMeetingId(null);
      onNotify('Buổi họp này đã kết thúc.');
      return;
    }
    setLobbyMeetingId(null);
    onEnterMeetingLive(meeting.id);
    setActiveRoom({
      meetingId: meeting.id,
      micOn: options.micOn,
      cameraOn: options.cameraOn,
    });
  };

  return (
    <section
      className="workspace-full-panel meetings-sharp font-meet-body overflow-x-hidden"
      style={{
        backgroundColor: 'var(--meet-page-bg)',
        color: 'var(--meet-text)',
      }}
      aria-label="Họp nhóm"
    >
      {/* Top Bar */}
      <header
        className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 px-3.5 py-3 sm:px-8 sm:py-4"
        style={{
          backgroundColor: 'var(--meet-surface)',
          borderBottom: '1px solid var(--meet-border)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
          <UthMeetLogo size="sm" className="sm:hidden" />
          <UthMeetLogo size="md" className="hidden sm:inline-flex" />
          <span
            className="hidden h-6 w-px sm:inline-block"
            style={{ backgroundColor: 'var(--meet-border)' }}
            aria-hidden="true"
          />
          <h1
            className="hidden text-[28px] font-bold leading-tight tracking-tight sm:block"
            style={{ color: 'var(--meet-text)' }}
          >
            Họp nhóm
          </h1>
        </div>

        <div ref={menuContainerRef} className="relative">
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[var(--meet-primary)] px-3.5 text-[15px] font-semibold text-white transition-colors duration-150 hover:bg-[var(--meet-primary-hover)] motion-reduce:transition-none sm:gap-2 sm:px-5 sm:text-[17px]"
          >
            <span>Tạo cuộc họp</span>
            <ChevronDown
              className={cn(
                'h-4 w-4 transition-transform duration-150 motion-reduce:transition-none sm:h-5 sm:w-5',
                menuOpen && 'rotate-180',
              )}
              strokeWidth={2}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Tác vụ tạo cuộc họp"
              className="absolute right-0 top-full z-30 mt-2 w-56 rounded-[12px] p-1.5 shadow-lg"
              style={{
                backgroundColor: 'var(--meet-surface)',
                border: '1px solid var(--meet-border)',
              }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={openInstantDialog}
                className="flex min-h-[44px] w-full items-center rounded-[12px] px-4 text-left text-[17px] font-medium hover:bg-[#F4F7F5] dark:hover:bg-[#1b1f27]"
                style={{ color: 'var(--meet-text)' }}
              >
                Họp ngay
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={openScheduleDialog}
                className="flex min-h-[44px] w-full items-center rounded-[12px] px-4 text-left text-[17px] font-medium hover:bg-[#F4F7F5] dark:hover:bg-[#1b1f27]"
                style={{ color: 'var(--meet-text)' }}
              >
                Hẹn lịch họp
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={openJoinDialog}
                className="flex min-h-[44px] w-full items-center rounded-[12px] px-4 text-left text-[17px] font-medium hover:bg-[#F4F7F5] dark:hover:bg-[#1b1f27]"
                style={{ color: 'var(--meet-text)' }}
              >
                Vào bằng mã
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content: centered vertically and horizontally on desktop, clean top-scroll on mobile */}
      <div className="flex flex-1 overflow-y-auto overflow-x-hidden px-3.5 py-4 sm:px-8 sm:py-7">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 sm:gap-6 lg:my-auto">
          {/* Reminder Strip (10 minutes before start OR late after start) directly above the 2 columns */}
          {visibleReminders.length > 0 && (
            <div className="flex flex-col gap-3" role="region" aria-label="Nhắc lịch họp">
              {visibleReminders.map((meeting) => {
                const state = getMeetingReminderState(meeting, now);
                if (!state) return null;
                const isLate = state.kind === 'late';

                return (
                  <div
                    key={meeting.id}
                    className="flex flex-col gap-3 rounded-[18px] p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 sm:rounded-[24px] sm:px-6 sm:py-4"
                    style={{
                      backgroundColor: 'var(--meet-remind-bg)',
                      border: `2px solid ${isLate ? 'var(--meet-orange)' : 'var(--meet-remind-border)'}`,
                      color: 'var(--meet-text)',
                    }}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-3.5">
                      <Bell
                        className="mt-0.5 h-5 w-5 shrink-0 sm:mt-0 sm:h-6 sm:w-6"
                        strokeWidth={2}
                        style={{ color: isLate ? 'var(--meet-orange)' : 'var(--meet-remind-icon)' }}
                        aria-hidden="true"
                      />
                      <p className="text-[15px] font-medium leading-snug sm:text-[16px]">
                        {isLate ? (
                          <>
                            <strong className="font-bold text-[#F26B1D]">Bạn đang bị trễ:</strong>{' '}
                            <strong className="font-bold">{meeting.title}</strong> đã bắt đầu được{' '}
                            <strong className="font-bold tabular-nums">{state.minutes} phút</strong>{' '}
                            (từ {meeting.startTime}).
                          </>
                        ) : (
                          <>
                            <strong className="font-bold">{meeting.title}</strong> sẽ bắt đầu sau{' '}
                            <strong className="font-bold tabular-nums">{state.minutes} phút</strong>{' '}
                            ({meeting.startTime}).
                          </>
                        )}
                      </p>
                    </div>
                    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center sm:gap-2.5">
                      <button
                        type="button"
                        onClick={() => onDismissReminder(meeting.id)}
                        className="min-h-[44px] rounded-[12px] px-3 text-[15px] font-medium sm:px-4 sm:text-[17px]"
                        style={{
                          backgroundColor: 'var(--meet-surface)',
                          border: '1px solid var(--meet-border)',
                          color: 'var(--meet-text)',
                        }}
                      >
                        Để sau
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEnterMeetingClick(meeting)}
                        className="min-h-[44px] rounded-[12px] px-3 text-[15px] font-semibold sm:px-5 sm:text-[17px]"
                        style={{
                          backgroundColor: 'var(--meet-text)',
                          color: 'var(--meet-surface)',
                        }}
                      >
                        Vào phòng
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 2 Equal-Height Columns */}
          <div className="grid grid-cols-1 items-stretch gap-5 sm:gap-7 lg:grid-cols-2">
            {/* Left Column: 4 Cards arranged 2x2 */}
            <div className="grid grid-cols-2 grid-rows-2 gap-3 sm:gap-5">
              {/* Card 1: Họp ngay (#F26B1D) */}
              <button
                type="button"
                onClick={openInstantDialog}
                className="group flex min-h-[138px] flex-col items-center justify-center gap-3 rounded-[18px] p-4 text-center transition-colors duration-150 hover:bg-[#F4F7F5] motion-reduce:transition-none sm:min-h-[196px] sm:gap-4 sm:rounded-[24px] sm:p-6"
                style={{
                  backgroundColor: 'var(--meet-surface)',
                  border: '1px solid var(--meet-border)',
                }}
              >
                <span
                  className="flex h-14 w-14 items-center justify-center rounded-[16px] sm:h-24 sm:w-24 sm:rounded-[20px]"
                  style={{
                    backgroundColor: 'var(--meet-orange)',
                    color: 'var(--meet-surface)',
                  }}
                >
                  <Video className="h-7 w-7 sm:h-10 sm:w-10" strokeWidth={2} />
                </span>
                <span
                  className="text-[16px] font-semibold leading-snug sm:text-[20px]"
                  style={{ color: 'var(--meet-text)' }}
                >
                  Họp ngay
                </span>
              </button>

              {/* Card 2: Vào bằng mã (#0B6B4C) */}
              <button
                type="button"
                onClick={openJoinDialog}
                className="group flex min-h-[138px] flex-col items-center justify-center gap-3 rounded-[18px] p-4 text-center transition-colors duration-150 hover:bg-[#F4F7F5] motion-reduce:transition-none sm:min-h-[196px] sm:gap-4 sm:rounded-[24px] sm:p-6"
                style={{
                  backgroundColor: 'var(--meet-surface)',
                  border: '1px solid var(--meet-border)',
                }}
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--meet-primary)] text-white transition-colors duration-150 group-hover:bg-[var(--meet-primary-hover)] sm:h-24 sm:w-24 sm:rounded-[20px]">
                  <Plus className="h-7 w-7 sm:h-10 sm:w-10" strokeWidth={2} />
                </span>
                <span
                  className="text-[16px] font-semibold leading-snug sm:text-[20px]"
                  style={{ color: 'var(--meet-text)' }}
                >
                  Vào bằng mã
                </span>
              </button>

              {/* Card 3: Hẹn lịch họp (#0B6B4C) */}
              <button
                type="button"
                onClick={openScheduleDialog}
                className="group flex min-h-[138px] flex-col items-center justify-center gap-3 rounded-[18px] p-4 text-center transition-colors duration-150 hover:bg-[#F4F7F5] motion-reduce:transition-none sm:min-h-[196px] sm:gap-4 sm:rounded-[24px] sm:p-6"
                style={{
                  backgroundColor: 'var(--meet-surface)',
                  border: '1px solid var(--meet-border)',
                }}
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--meet-primary)] text-white transition-colors duration-150 group-hover:bg-[var(--meet-primary-hover)] sm:h-24 sm:w-24 sm:rounded-[20px]">
                  <svg
                    viewBox="0 0 40 40"
                    fill="none"
                    className="h-7 w-7 sm:h-10 sm:w-10"
                    aria-hidden="true"
                  >
                    <rect
                      x="5"
                      y="8"
                      width="30"
                      height="27"
                      rx="4"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <line
                      x1="13"
                      y1="4"
                      x2="13"
                      y2="11"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <line
                      x1="27"
                      y1="4"
                      x2="27"
                      y2="11"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <line x1="5" y1="16" x2="35" y2="16" stroke="#FFFFFF" strokeWidth="2" />
                    <text
                      x="20"
                      y="29"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="13"
                      fontWeight="700"
                      fontFamily="Be Vietnam Pro, sans-serif"
                    >
                      {todayDayNumber}
                    </text>
                  </svg>
                </span>
                <span
                  className="text-[16px] font-semibold leading-snug sm:text-[20px]"
                  style={{ color: 'var(--meet-text)' }}
                >
                  Hẹn lịch họp
                </span>
              </button>

              {/* Card 4: Chia sẻ màn hình (#0B6B4C) */}
              <button
                type="button"
                onClick={() => setShareReminderOpen(true)}
                className="group flex min-h-[138px] flex-col items-center justify-center gap-3 rounded-[18px] p-4 text-center transition-colors duration-150 hover:bg-[#F4F7F5] motion-reduce:transition-none sm:min-h-[196px] sm:gap-4 sm:rounded-[24px] sm:p-6"
                style={{
                  backgroundColor: 'var(--meet-surface)',
                  border: '1px solid var(--meet-border)',
                }}
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--meet-primary)] text-white transition-colors duration-150 group-hover:bg-[var(--meet-primary-hover)] sm:h-24 sm:w-24 sm:rounded-[20px]">
                  <svg
                    viewBox="0 0 40 40"
                    fill="none"
                    className="h-7 w-7 sm:h-10 sm:w-10"
                    aria-hidden="true"
                  >
                    <rect
                      x="4"
                      y="8"
                      width="32"
                      height="24"
                      rx="4"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <path
                      d="M20 26V14M20 14L14.5 19.5M20 14L25.5 19.5"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <span
                  className="text-[16px] font-semibold leading-snug sm:text-[20px]"
                  style={{ color: 'var(--meet-text)' }}
                >
                  Chia sẻ màn hình
                </span>
              </button>
            </div>

            {/* Right Column: Clock Banner + Upcoming Meetings Card */}
            <div
              className="flex flex-col overflow-hidden rounded-[18px] sm:rounded-[24px]"
              style={{
                backgroundColor: 'var(--meet-surface)',
                border: '1px solid var(--meet-border)',
              }}
            >
              {/* Clock Banner (#0D4A37) */}
              <div
                className="relative overflow-hidden px-5 pb-20 pt-5 sm:px-8 sm:pb-28 sm:pt-7"
                style={{
                  backgroundColor: 'var(--meet-banner-bg)',
                  color: 'var(--meet-surface)',
                }}
              >
                <div className="relative z-10">
                  <p className="text-[44px] font-bold leading-none tracking-tight tabular-nums sm:text-[72px]">
                    {formatClock(now)}
                  </p>
                  <p
                    className="mt-2 text-[15px] font-medium sm:mt-2.5 sm:text-[16px]"
                    style={{ color: 'var(--meet-page-bg)' }}
                  >
                    {formatVietnameseDate(now)}
                  </p>
                </div>

                {/* Flat SVG illustration: sun #E5C074, hills #196A52, road #5BA98B */}
                <svg
                  viewBox="0 0 560 150"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full sm:h-32"
                >
                  <circle cx="472" cy="36" r="20" fill="#E5C074" />
                  <path
                    d="M0 108C94 72 204 82 310 108C404 130 486 84 560 94V150H0V108Z"
                    fill="#196A52"
                  />
                  <path
                    d="M322 150C336 130 364 118 394 108C410 103 422 97 428 91C432 98 426 108 412 119C394 133 382 142 378 150H322Z"
                    fill="#5BA98B"
                  />
                  <rect x="64" y="102" width="5" height="16" fill="#0D4A37" />
                  <circle cx="66.5" cy="94" r="12" fill="#0B6B4C" />
                  <rect x="94" y="110" width="4" height="14" fill="#0D4A37" />
                  <circle cx="96" cy="103" r="9" fill="#0B6B4C" />
                  <rect x="488" y="98" width="5" height="18" fill="#0D4A37" />
                  <circle cx="490.5" cy="90" r="12" fill="#0B6B4C" />
                  <rect x="518" y="108" width="4" height="14" fill="#0D4A37" />
                  <circle cx="520" cy="101" r="9" fill="#0B6B4C" />
                </svg>
              </div>

              {/* Upcoming Schedule Header */}
              <div
                className="flex items-center justify-between px-4 py-3.5 sm:px-6 sm:py-4"
                style={{ borderBottom: '1px solid var(--meet-border)' }}
              >
                <h2
                  className="text-[18px] font-bold sm:text-[20px]"
                  style={{ color: 'var(--meet-text)' }}
                >
                  Lịch sắp tới
                </h2>
                <span
                  className="text-[15px] font-medium tabular-nums sm:text-[16px]"
                  style={{ color: 'var(--meet-text-secondary)' }}
                >
                  {upcomingList.length} buổi
                </span>
              </div>

              {/* Upcoming Meetings List */}
              <div className="flex flex-1 flex-col divide-y divide-[#CBD8D1]">
                {upcomingList.length === 0 ? (
                  <div
                    className="flex flex-1 items-center justify-center px-4 py-10 text-center text-[16px] font-normal sm:px-6 sm:py-12"
                    style={{ color: 'var(--meet-text-secondary)' }}
                  >
                    Chưa có lịch họp
                  </div>
                ) : (
                  upcomingList.map((row) => (
                    <div
                      key={row.key}
                      className="flex flex-col gap-3 px-4 py-3.5 hover:bg-[#F4F7F5] dark:hover:bg-[#1b1f27] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-4"
                    >
                      <div className="min-w-0 flex-1">
                        <h3
                          className="break-words text-[17px] font-semibold leading-snug sm:truncate sm:text-[19px]"
                          style={{ color: 'var(--meet-text)' }}
                        >
                          {row.title}
                        </h3>
                        <p
                          className="mt-1 flex items-center gap-2 text-[15px] font-normal sm:text-[16px]"
                          style={{ color: 'var(--meet-text-secondary)' }}
                        >
                          <Clock
                            className="h-4 w-4 shrink-0"
                            strokeWidth={2}
                            style={{ color: 'var(--meet-primary)' }}
                          />
                          <span>{row.timeLabel}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (row.meeting) handleEnterMeetingClick(row.meeting);
                          else if (row.calendarEventId) onOpenCalendarEvent(row.calendarEventId);
                        }}
                        className="min-h-[44px] w-full shrink-0 rounded-[12px] bg-[var(--meet-primary)] px-5 text-[16px] font-semibold text-white transition-colors duration-150 hover:bg-[var(--meet-primary-hover)] motion-reduce:transition-none sm:w-auto sm:min-w-[88px] sm:text-[17px]"
                      >
                        {row.meeting ? 'Vào' : 'Xem'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dialog: Họp ngay */}
      <Dialog open={instantOpen} onOpenChange={setInstantOpen}>
        <DialogContent
          className="meetings-sharp max-h-[90dvh] w-[calc(100vw-24px)] max-w-md overflow-y-auto rounded-[20px] p-5 shadow-lg sm:rounded-[24px] sm:p-6"
          style={{
            backgroundColor: 'var(--meet-surface)',
            border: '1px solid var(--meet-border)',
            color: 'var(--meet-text)',
          }}
        >
          <DialogHeader className="text-left">
            <DialogTitle className="text-[22px] font-bold" style={{ color: 'var(--meet-text)' }}>
              Họp ngay
            </DialogTitle>
            <DialogDescription className="text-[16px]" style={{ color: 'var(--meet-text-secondary)' }}>
              Tạo phòng họp mới bằng tài khoản {SCHOOL_EMAIL_CONFIG.displayDomain}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleInstantSubmit} className="mt-2 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="instant-room-title"
                className="text-[16px] font-medium"
                style={{ color: 'var(--meet-text)' }}
              >
                Tên phòng
              </label>
              <Input
                id="instant-room-title"
                value={instantTitle}
                onChange={(e) => {
                  setInstantTitle(e.target.value);
                  if (instantError && isSchoolAccount) setInstantError(null);
                }}
                placeholder="Ví dụ: Họp nhanh nhóm đồ án"
                className="h-11 rounded-[12px] border-[#CBD8D1] text-[16px] dark:border-[#232730] dark:bg-[#1b1f27] dark:text-[#f1f3f7]"
              />
            </div>

            <label
              htmlFor="instant-approval"
              className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[12px] border border-[#CBD8D1] bg-[#F4F7F5] px-3.5 py-2.5 text-[16px] font-medium dark:border-[#232730] dark:bg-[#1b1f27]"
              style={{ color: 'var(--meet-text)' }}
            >
              <input
                id="instant-approval"
                type="checkbox"
                checked={instantRequireApproval}
                onChange={(e) => setInstantRequireApproval(e.target.checked)}
                className="h-5 w-5 accent-[#0B6B4C]"
              />
              <span>Duyệt người trước khi cho vào</span>
            </label>

            {instantError && (
              <p className="flex items-start gap-2 rounded-[12px] border border-[#F2B21D] bg-[#FFF1CC] px-3 py-2 text-[16px] font-medium text-[#14231D] dark:border-[#b45309] dark:bg-[#1f1a10] dark:text-[#fde68a]">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#8A5A00] dark:text-[#f59e0b]" strokeWidth={2} />
                <span>{instantError}</span>
              </p>
            )}

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setInstantOpen(false)}
                className="min-h-[44px] rounded-[12px] border-[#CBD8D1] text-[17px] font-medium text-[#14231D] dark:border-[#2a303c] dark:bg-transparent dark:text-[#f1f3f7] dark:hover:bg-[#1b1f27]"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="min-h-[44px] rounded-[12px] bg-[var(--meet-orange)] text-[17px] font-semibold text-white hover:bg-[#d95d16]"
              >
                Bắt đầu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Vào bằng mã */}
      <Dialog open={joinOpen} onOpenChange={setJoinOpen}>
        <DialogContent
          className="meetings-sharp max-h-[90dvh] w-[calc(100vw-24px)] max-w-md overflow-y-auto rounded-[20px] p-5 shadow-lg sm:rounded-[24px] sm:p-6"
          style={{
            backgroundColor: 'var(--meet-surface)',
            border: '1px solid var(--meet-border)',
            color: 'var(--meet-text)',
          }}
        >
          <DialogHeader className="text-left">
            <DialogTitle className="text-[22px] font-bold" style={{ color: 'var(--meet-text)' }}>
              Vào bằng mã
            </DialogTitle>
            <DialogDescription className="text-[16px]" style={{ color: 'var(--meet-text-secondary)' }}>
              Nhập mã phòng hoặc dán liên kết cuộc họp. Chỉ tài khoản{' '}
              {SCHOOL_EMAIL_CONFIG.displayDomain} được tham gia.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleJoinSubmit} className="mt-2 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="join-code-input"
                className="text-[16px] font-medium"
                style={{ color: 'var(--meet-text)' }}
              >
                Mã phòng hoặc liên kết
              </label>
              <Input
                id="join-code-input"
                value={joinInput}
                onChange={(e) => {
                  setJoinInput(e.target.value);
                  if (joinError) setJoinError(null);
                }}
                placeholder="Ví dụ: uth-cntt-204"
                className="h-11 rounded-[12px] border-[#CBD8D1] text-[16px] dark:border-[#232730] dark:bg-[#1b1f27] dark:text-[#f1f3f7]"
              />
            </div>

            {joinError && (
              <p className="flex items-start gap-2 rounded-[12px] border border-[#F2B21D] bg-[#FFF1CC] px-3 py-2 text-[16px] font-medium text-[#14231D] dark:border-[#b45309] dark:bg-[#1f1a10] dark:text-[#fde68a]">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#8A5A00] dark:text-[#f59e0b]" strokeWidth={2} />
                <span>{joinError}</span>
              </p>
            )}

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setJoinOpen(false)}
                className="min-h-[44px] rounded-[12px] border-[#CBD8D1] text-[17px] font-medium text-[#14231D] dark:border-[#2a303c] dark:bg-transparent dark:text-[#f1f3f7] dark:hover:bg-[#1b1f27]"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="min-h-[44px] rounded-[12px] bg-[var(--meet-primary)] text-[17px] font-semibold text-white hover:bg-[var(--meet-primary-hover)]"
              >
                Tham gia
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Hẹn lịch họp */}
      <ScheduleMeetingDialog
        open={scheduleOpen}
        editingMeeting={null}
        onClose={() => setScheduleOpen(false)}
        onSave={(payload) => {
          onSaveScheduledMeeting(payload);
          setScheduleOpen(false);
        }}
      />

      {/* Dialog: Nhắc vào phòng trước khi chia sẻ màn hình */}
      <Dialog open={shareReminderOpen} onOpenChange={setShareReminderOpen}>
        <DialogContent
          className="meetings-sharp max-h-[90dvh] w-[calc(100vw-24px)] max-w-md overflow-y-auto rounded-[20px] p-5 shadow-lg sm:rounded-[24px] sm:p-6"
          style={{
            backgroundColor: 'var(--meet-surface)',
            border: '1px solid var(--meet-border)',
            color: 'var(--meet-text)',
          }}
        >
          <DialogHeader className="text-left">
            <DialogTitle className="text-[22px] font-bold" style={{ color: 'var(--meet-text)' }}>
              Chia sẻ màn hình
            </DialogTitle>
            <DialogDescription className="text-[16px]" style={{ color: 'var(--meet-text-secondary)' }}>
              Bạn chưa ở trong phòng họp nào. Hãy tạo phòng hoặc vào một buổi họp trước khi chia sẻ
              màn hình.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShareReminderOpen(false)}
              className="min-h-[44px] rounded-[12px] border-[#CBD8D1] text-[17px] font-medium text-[#14231D] dark:border-[#2a303c] dark:bg-transparent dark:text-[#f1f3f7] dark:hover:bg-[#1b1f27]"
            >
              Đóng
            </Button>
            <Button
              type="button"
              onClick={() => {
                setShareReminderOpen(false);
                openInstantDialog();
              }}
              className="min-h-[44px] rounded-[12px] bg-[var(--meet-primary)] text-[17px] font-semibold text-white hover:bg-[var(--meet-primary-hover)]"
            >
              Họp ngay
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pre-join Lobby Dialog */}
      <MeetingLobbyDialog
        key={lobbyMeeting?.scheduledEndAt ? lobbyMeeting.id : 'default'}
        initialMicOn={!lobbyMeeting?.scheduledEndAt}
        meeting={lobbyMeeting}
        open={Boolean(lobbyMeeting)}
        defaultEmail={userEmail}
        userName={userName}
        userInitials={userInitials}
        onOpenChange={(open) => {
          if (!open) setLobbyMeetingId(null);
        }}
        onEnterRoom={handleEnterRoom}
        onCopyLink={copyLink}
      />

      {/* Active Meeting Room */}
      {roomMeeting && activeRoom && (
        <MeetingRoomModal
          meeting={roomMeeting}
          initialMicOn={activeRoom.micOn}
          initialCameraOn={activeRoom.cameraOn}
          onLeave={() => setActiveRoom(null)}
          onEndMeetingForAll={(meetingId, durationText) => {
            setActiveRoom(null);
            onEndMeetingForAll(meetingId, durationText);
          }}
          onUpdateJoinPolicy={onUpdateJoinPolicy}
          onApproveAttendee={onApproveAttendee}
          onRejectAttendee={onRejectAttendee}
          onSimulateJoinRequest={onSimulateJoinRequest}
          onCopyLink={copyLink}
        />
      )}
    </section>
  );
}
