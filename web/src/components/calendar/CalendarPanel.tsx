import { useState } from 'react';
import { Bell, ChevronLeft, ChevronRight, Plus, Video } from 'lucide-react';
import { calendarDate, calendarTime, eventTime, type CalendarEvent } from '@/data/calendarFixture';
import './calendar.css';

const filters = { all: 'Tất cả', personal: 'Cá nhân', group: 'Nhóm' };
const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

interface CalendarPanelProps {
  events: CalendarEvent[];
  now: Date;
  onCreate: (day: string) => void;
  onOpen: (id: string) => void;
}

export function CalendarPanel({ events, now, onCreate, onOpen }: CalendarPanelProps) {
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [filter, setFilter] = useState<keyof typeof filters>('all');
  const firstOffset = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: Math.ceil((firstOffset + daysInMonth) / 7) * 7 }, (_, index) =>
    new Date(month.getFullYear(), month.getMonth(), index - firstOffset + 1));
  const today = calendarDate(now);
  const byDay = new Map<string, CalendarEvent[]>();
  const upcoming = new Map<string, CalendarEvent[]>();

  const filteredEvents = events.filter((event) =>
    filter === 'all' || Boolean(event.groupId) === (filter === 'group'),
  ).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  for (const event of filteredEvents) {
    const day = calendarDate(new Date(event.start));
    byDay.set(day, [...(byDay.get(day) ?? []), event]);
    if (!event.cancelled && Date.parse(event.start) >= +now) {
      upcoming.set(day, [...(upcoming.get(day) ?? []), event]);
    }
  }

  function changeMonth(offset: number) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));
  }

  return (
    <section className="workspace-full-panel calendar-panel" aria-label="Lịch">
      <header className="calendar-header">
        <div>
          <h1>Lịch</h1>
          <p>{import.meta.env.DEV ? 'Dữ liệu mô phỏng trên trình duyệt' : 'Chưa kết nối dịch vụ Lịch'}</p>
        </div>
        <button className="calendar-primary" onClick={() => onCreate(today)}><Plus size={18} /> Tạo sự kiện</button>
      </header>
      <div className="calendar-layout">
        <div className="calendar-box">
          <div className="calendar-toolbar">
            <div className="calendar-month">
              <button aria-label="Tháng trước" onClick={() => changeMonth(-1)}><ChevronLeft size={18} /></button>
              <h2 aria-live="polite">Tháng {month.getMonth() + 1}, {month.getFullYear()}</h2>
              <button aria-label="Tháng sau" onClick={() => changeMonth(1)}><ChevronRight size={18} /></button>
            </div>
            <div className="calendar-filters" role="group" aria-label="Phạm vi sự kiện">
              {Object.entries(filters).map(([key, label]) => (
                <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key as keyof typeof filters)}>{label}</button>
              ))}
            </div>
            <button onClick={() => setMonth(new Date(now.getFullYear(), now.getMonth(), 1))}>Hôm nay</button>
          </div>
          <div className="calendar-grid">
            {weekdays.map((day) => <div className="calendar-weekday" key={day}>{day}</div>)}
            {days.map((day) => {
              const key = calendarDate(day);
              return (
                <div className="calendar-day" key={key} data-today={key === today} data-outside={day.getMonth() !== month.getMonth()}>
                  <div className="calendar-day-header">
                    <time dateTime={key} aria-current={key === today ? 'date' : undefined}>{day.getDate()}</time>
                    <button aria-label={'Tạo sự kiện ngày ' + day.toLocaleDateString('vi-VN')} onClick={() => onCreate(key)}><Plus size={14} /></button>
                  </div>
                  <div className="calendar-day-events">
                    {byDay.get(key)?.map((event) => {
                      const TypeIcon = event.kind === 'meeting' ? Video : Bell;
                      return (
                        <button className="calendar-event" data-group={Boolean(event.groupId)} data-cancelled={event.cancelled} key={event.id}
                          title={event.title} aria-label={calendarTime(event.start) + ' ' + event.title} onClick={() => onOpen(event.id)}>
                          <TypeIcon size={14} /><span>{calendarTime(event.start)} {event.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <aside className="calendar-box calendar-upcoming">
          <h2>Sự kiện sắp tới</h2>
          {!upcoming.size && <p>Không có sự kiện sắp tới.</p>}
          {Array.from(upcoming, ([day, entries]) => (
            <section key={day}>
              <h3 className="calendar-badge">{day === today ? 'Hôm nay, ' : ''}
                {new Date(entries[0].start).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', ...(day === today ? {} : { weekday: 'long' }) })}
              </h3>
              {entries.map((event) => (
                <button className="calendar-upcoming-event" data-group={Boolean(event.groupId)} key={event.id} onClick={() => onOpen(event.id)}>
                  <strong>{event.title}</strong>
                  <span>{eventTime(event)} · {event.groupId ? 'Nhóm' : 'Cá nhân'}</span>
                  <span>{event.kind === 'meeting' ? <Video size={15} /> : <Bell size={15} />}
                    {event.kind === 'meeting' ? 'Họp trực tuyến' : 'Nhắc nhở'}
                    {event.reminder > 0 && <Bell size={14} aria-label="Có nhắc lịch" />}
                  </span>
                </button>
              ))}
            </section>
          ))}
        </aside>
      </div>
    </section>
  );
}
