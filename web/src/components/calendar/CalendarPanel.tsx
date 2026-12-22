import { useEffect, useRef, useState } from 'react';
import { Bell, CalendarDays, ChevronLeft, ChevronRight, Plus, Video } from 'lucide-react';
import {
  calendarDate, calendarInput, calendarTime, eventState, eventTime, statusLabels,
  type CalendarEvent, type CalendarGroup,
} from '@/data/calendarFixture';
import './calendar.css';

const filters = { all: 'Tất cả', personal: 'Cá nhân', group: 'Nhóm' };
const weekdays = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

/** Parts of the day shown as rows. Hours are [from, to); quickHour is the default start for "+". */
const slots = [
  { key: 'morning', label: 'Sáng', from: 0, to: 12, quickHour: 9 },
  { key: 'afternoon', label: 'Chiều', from: 12, to: 18, quickHour: 14 },
  { key: 'evening', label: 'Tối', from: 18, to: 24, quickHour: 19 },
] as const;

/** States drawn in neutral colours with a status badge. */
const finishedStates = new Set(['cancelled', 'ended', 'expired', 'due']);

/** Colour group of an event card; a finished or overdue state wins over the event's type. */
function eventTone(event: CalendarEvent, finished: boolean) {
  if (finished) return 'finished';
  if (event.kind === 'meeting') return 'meeting';
  return event.groupId ? 'group' : 'personal';
}

interface CalendarPanelProps {
  events: CalendarEvent[];
  groups?: CalendarGroup[];
  now: Date;
  /** A date (YYYY-MM-DD) or a date and time (YYYY-MM-DDTHH:mm) to prefill the editor with. */
  onCreate: (day: string) => void;
  onOpen: (id: string) => void;
}

function startOfWeek(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function weekRangeLabel(first: Date, last: Date) {
  const tail = `${pad(last.getDate())}/${pad(last.getMonth() + 1)}/${last.getFullYear()}`;
  if (first.getFullYear() !== last.getFullYear()) {
    return `${pad(first.getDate())}/${pad(first.getMonth() + 1)}/${first.getFullYear()} – ${tail}`;
  }
  if (first.getMonth() !== last.getMonth()) return `${pad(first.getDate())}/${pad(first.getMonth() + 1)} – ${tail}`;
  return `${first.getDate()} – ${tail}`;
}

/**
 * Start time to prefill when "+" is pressed in a slot, or null when no future start fits in it.
 * Future days use the slot's default hour; today uses that hour or the next 5-minute mark after now.
 */
function quickStart(day: Date, slot: (typeof slots)[number], now: Date) {
  const slotEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), slot.to);
  let start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), slot.quickHour);
  if (+start <= +now) {
    const step = 5 * 60000;
    start = new Date(Math.floor(+now / step) * step + step);
  }
  return +start < +slotEnd ? start : null;
}

export function CalendarPanel({ events, groups = [], now, onCreate, onOpen }: CalendarPanelProps) {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(now));
  const [filter, setFilter] = useState<keyof typeof filters>('all');
  const dateInput = useRef<HTMLInputElement>(null);
  const upcomingList = useRef<HTMLDivElement>(null);
  // Which edges of the upcoming list have content scrolled past them, to fade those edges out.
  const [listFade, setListFade] = useState({ top: false, bottom: false });

  function updateListFade() {
    const list = upcomingList.current;
    if (!list) return;
    const top = list.scrollTop > 1;
    const bottom = list.scrollTop + list.clientHeight < list.scrollHeight - 1;
    setListFade((current) => (current.top === top && current.bottom === bottom ? current : { top, bottom }));
  }

  // Re-check when the list's size or content changes (filter, new events, window resize).
  useEffect(() => {
    const list = upcomingList.current;
    if (!list) return;
    updateListFade();
    const observer = new ResizeObserver(updateListFade);
    observer.observe(list);
    for (const child of Array.from(list.children)) observer.observe(child);
    return () => observer.disconnect();
  });
  const days = Array.from({ length: 7 }, (_, index) =>
    new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + index));
  const today = calendarDate(now);
  const groupNames = new Map(groups.map((group) => [group.id, group.name]));

  const filteredEvents = events.filter((event) =>
    filter === 'all' || Boolean(event.groupId) === (filter === 'group'),
  ).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  // Events keyed by "<day>|<slot>", already in start-time order; upcoming ones grouped by day for the side list.
  const bySlot = new Map<string, CalendarEvent[]>();
  const upcoming = new Map<string, CalendarEvent[]>();
  for (const event of filteredEvents) {
    const start = new Date(event.start);
    const slot = slots.find((item) => start.getHours() < item.to) ?? slots[slots.length - 1];
    const key = calendarDate(start) + '|' + slot.key;
    bySlot.set(key, [...(bySlot.get(key) ?? []), event]);
    if (!event.cancelled && +start >= +now) {
      const day = calendarDate(start);
      upcoming.set(day, [...(upcoming.get(day) ?? []), event]);
    }
  }

  function openDatePicker() {
    const input = dateInput.current;
    if (!input) return;
    try {
      input.showPicker();
    } catch {
      input.focus();
      input.click();
    }
  }

  function changeWeek(offset: number) {
    setWeekStart(new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + offset * 7));
  }

  return (
    <section className="workspace-full-panel calendar-panel" aria-label="Lịch">
      <h1 className="sr-only">Lịch</h1>
      <div className="calendar-toolbar">
        <div className="calendar-filters" role="group" aria-label="Phạm vi sự kiện">
          {Object.entries(filters).map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key as keyof typeof filters)}>{label}</button>
          ))}
        </div>
        <div className="calendar-week-nav">
          <button aria-label="Tuần trước" onClick={() => changeWeek(-1)}><ChevronLeft size={18} /></button>
          <span className="calendar-date-pick">
            <button className="calendar-date-trigger" aria-label={'Chọn ngày, đang xem ' + weekRangeLabel(days[0], days[6])}
              onClick={openDatePicker}>
              <CalendarDays size={17} aria-hidden="true" />
              <span aria-live="polite">{weekRangeLabel(days[0], days[6])}</span>
            </button>
            <input ref={dateInput} type="date" tabIndex={-1} aria-hidden="true" value={calendarDate(weekStart)}
              onChange={(event) => {
                if (!event.target.value) return;
                const [y, m, d] = event.target.value.split('-').map(Number);
                setWeekStart(startOfWeek(new Date(y, m - 1, d)));
              }} />
          </span>
          <button aria-label="Tuần sau" onClick={() => changeWeek(1)}><ChevronRight size={18} /></button>
          <button onClick={() => setWeekStart(startOfWeek(now))}>Hôm nay</button>
        </div>
        <button className="calendar-primary calendar-create" onClick={() => onCreate(today)}><Plus size={18} /> Tạo sự kiện</button>
      </div>

      <div className="calendar-layout">
        <div className="calendar-week-scroll">
          <div className="calendar-week" role="table" aria-label={'Lịch tuần ' + weekRangeLabel(days[0], days[6])}>
            <div className="calendar-week-row" role="row">
              <div className="calendar-week-corner" role="columnheader"><span className="sr-only">Buổi</span></div>
              {days.map((day, index) => {
                const key = calendarDate(day);
                return (
                  <div className="calendar-week-day" role="columnheader" key={key} data-today={key === today || undefined}
                    aria-current={key === today ? 'date' : undefined}>
                    <strong>{weekdays[index]}</strong>
                    <time dateTime={key}>{pad(day.getDate())}/{pad(day.getMonth() + 1)}</time>
                  </div>
                );
              })}
            </div>
  
            {slots.map((slot) => (
              <div className="calendar-week-row" role="row" key={slot.key}>
                <div className="calendar-week-slot" role="rowheader">{slot.label}</div>
                {days.map((day, index) => {
                  const key = calendarDate(day);
                  const cellEvents = bySlot.get(key + '|' + slot.key) ?? [];
                  const quick = quickStart(day, slot, now);
                  const cellLabel = `${weekdays[index]} ${day.toLocaleDateString('vi-VN')}, buổi ${slot.label.toLowerCase()}`;
                  return (
                    <div className="calendar-week-cell" role="cell" key={key} data-today={key === today || undefined}
                      aria-label={cellLabel}>
                      {quick && (
                        <button className="calendar-week-add" aria-label={'Tạo sự kiện ' + cellLabel}
                          onClick={() => onCreate(calendarInput(quick))}>
                          <Plus size={15} />
                        </button>
                      )}
                      {cellEvents.length > 0 && (
                        <div className="calendar-week-events">
                          {cellEvents.map((event) => {
                            const TypeIcon = event.kind === 'meeting' ? Video : Bell;
                            const state = eventState(event, now);
                            const finished = finishedStates.has(state);
                            const time = event.kind === 'meeting' ? eventTime(event) : calendarTime(event.start);
                            const groupName = event.groupId ? groupNames.get(event.groupId) : undefined;
                            return (
                              <button className="calendar-week-event" key={event.id} onClick={() => onOpen(event.id)}
                                data-tone={eventTone(event, finished)} data-finished={finished || undefined}
                                data-cancelled={event.cancelled || undefined}
                                title={event.title} aria-label={`${time} ${event.title}${finished ? ', ' + statusLabels[state] : ''}`}>
                                <TypeIcon size={18} aria-hidden="true" />
                                <span className="calendar-week-event-body">
                                  <strong>{event.title}</strong>
                                  <span>{time}</span>
                                  {groupName && <span className="calendar-week-event-group">{groupName}</span>}
                                  {finished && <span className="calendar-badge" data-neutral="true">{statusLabels[state]}</span>}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <aside className="calendar-upcoming" aria-label="Sự kiện sắp tới">
          <h2>Sự kiện sắp tới</h2>
          <div className="calendar-upcoming-list" ref={upcomingList} onScroll={updateListFade}
            data-fade-top={listFade.top || undefined} data-fade-bottom={listFade.bottom || undefined}>
          {!upcoming.size && <p>Không có sự kiện sắp tới.</p>}
          {Array.from(upcoming, ([day, entries]) => (
            <section key={day}>
              <h3 className="calendar-badge">{day === today ? 'Hôm nay, ' : ''}
                {new Date(entries[0].start).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', ...(day === today ? {} : { weekday: 'long' }) })}
              </h3>
              {entries.map((event) => (
                <button className="calendar-upcoming-event" key={event.id} onClick={() => onOpen(event.id)}
                  data-tone={eventTone(event, finishedStates.has(eventState(event, now)))}>
                  <strong>{event.title}</strong>
                  <span>{eventTime(event)} · {event.groupId ? 'Nhóm' : 'Cá nhân'}</span>
                  <span>{event.kind === 'meeting' ? <Video size={16} /> : <Bell size={16} />}
                    {event.kind === 'meeting' ? 'Họp trực tuyến' : 'Nhắc nhở'}
                    {event.reminder > 0 && <Bell size={16} aria-label="Có nhắc lịch" />}
                  </span>
                </button>
              ))}
            </section>
          ))}
          </div>
        </aside>
      </div>
      <p className="calendar-note">{import.meta.env.DEV ? 'Dữ liệu mô phỏng trên trình duyệt' : 'Chưa kết nối dịch vụ Lịch'}</p>
    </section>
  );
}
