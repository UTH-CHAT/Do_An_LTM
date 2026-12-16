import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { getMeetingReminderState, type MeetingItem } from '@/data/meetings';

const NOTIFIED_STORAGE_KEY = 'uth-chat-meeting-notified-v1';

function loadNotifiedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(NOTIFIED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveNotifiedIds(ids: Set<string>) {
  try {
    localStorage.setItem(NOTIFIED_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage errors
  }
}

interface MeetingReminderBarProps {
  meetings: MeetingItem[];
  now: Date;
  dismissedIds: Set<string>;
  onJoinRoom: (meeting: MeetingItem) => void;
  onDismiss: (meetingId: string) => void;
}

export function MeetingReminderBar({
  meetings,
  now,
  dismissedIds,
  onJoinRoom,
  onDismiss,
}: MeetingReminderBarProps) {
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'),
  );

  // Send browser notification once per meeting when permission is granted
  useEffect(() => {
    if (notifPermission !== 'granted' || meetings.length === 0) return;

    const notified = loadNotifiedIds();
    let changed = false;

    for (const meeting of meetings) {
      const state = getMeetingReminderState(meeting, now);
      if (!state) continue;
      const notifyKey = `${meeting.id}:${state.kind}`;
      if (notified.has(notifyKey)) continue;
      try {
        if (state.kind === 'late') {
          new Notification(`Bạn đang bị trễ: ${meeting.title}`, {
            body: `Buổi họp đã bắt đầu được ${state.minutes} phút (từ ${meeting.startTime}). Bấm vào UTH Chat để vào phòng ngay.`,
            tag: `uth-meeting-late-${meeting.id}`,
          });
        } else {
          new Notification(`Sắp tới giờ họp: ${meeting.title}`, {
            body: `Còn ${state.minutes} phút (${meeting.startTime} - ${meeting.endTime}). Bấm vào UTH Chat để vào phòng.`,
            tag: `uth-meeting-soon-${meeting.id}`,
          });
        }
        notified.add(notifyKey);
        changed = true;
      } catch {
        // Ignore browser notification errors
      }
    }

    if (changed) {
      saveNotifiedIds(notified);
    }
  }, [meetings, now, notifPermission]);

  const visibleMeetings = meetings.filter((m) => !dismissedIds.has(m.id));
  if (visibleMeetings.length === 0) return null;

  const handleRequestPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore permission request failure
    }
  };

  return (
    <div
      className="meeting-reminder-bar fixed left-[56px] right-0 top-0 z-40 flex flex-col gap-2 px-2.5 py-2 md:left-[120px] md:px-6 md:py-2.5"
      role="region"
      aria-label="Nhắc lịch họp sắp diễn ra"
    >
      {visibleMeetings.map((meeting) => {
        const state = getMeetingReminderState(meeting, now);
        if (!state) return null;
        const isLate = state.kind === 'late';

        return (
          <div
            key={meeting.id}
            className="mx-auto flex w-full max-w-[1200px] flex-col gap-2.5 rounded-[18px] p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:rounded-[24px] sm:px-5 sm:py-3.5"
            style={{
              backgroundColor: 'var(--meet-remind-bg)',
              border: `2px solid ${isLate ? 'var(--meet-orange)' : 'var(--meet-remind-border)'}`,
              color: 'var(--meet-text)',
            }}
          >
            <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center sm:gap-3">
              <Bell
                className="mt-0.5 h-5 w-5 shrink-0 sm:mt-0 sm:h-6 sm:w-6"
                strokeWidth={2}
                style={{ color: isLate ? 'var(--meet-orange)' : 'var(--meet-remind-icon)' }}
                aria-hidden="true"
              />
              <p className="text-[14px] font-medium leading-snug sm:text-[16px]">
                {isLate ? (
                  <>
                    <strong className="font-bold text-[#F26B1D]">Trễ giờ:</strong>{' '}
                    <strong className="font-bold">{meeting.title}</strong> đã bắt đầu được{' '}
                    <strong className="font-bold tabular-nums">{state.minutes} phút</strong> (từ{' '}
                    {meeting.startTime}).
                  </>
                ) : (
                  <>
                    <strong className="font-bold">{meeting.title}</strong> sẽ bắt đầu sau{' '}
                    <strong className="font-bold tabular-nums">{state.minutes} phút</strong> (
                    {meeting.startTime}).
                  </>
                )}
              </p>
            </div>

            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2.5">
              {notifPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleRequestPermission}
                  className="col-span-2 min-h-[44px] rounded-[12px] px-3 text-[15px] font-medium transition-colors sm:col-span-1 sm:px-4 sm:text-[16px]"
                  style={{
                    backgroundColor: 'var(--meet-surface)',
                    border: '1px solid var(--meet-border)',
                    color: 'var(--meet-text)',
                  }}
                >
                  Bật thông báo
                </button>
              )}
              <button
                type="button"
                onClick={() => onDismiss(meeting.id)}
                className="min-h-[44px] rounded-[12px] px-3 text-[15px] font-medium transition-colors sm:px-4 sm:text-[16px]"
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
                onClick={() => onJoinRoom(meeting)}
                className="min-h-[44px] rounded-[12px] px-3 text-[15px] font-semibold transition-colors sm:px-5 sm:text-[16px]"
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
  );
}
