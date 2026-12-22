import { useRef, useState, type FormEvent } from 'react';
import { Bell, CalendarDays, UserRound, Users, Video } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { calendarInput, reminderOptions, type CalendarEvent, type CalendarGroup } from '@/data/calendarFixture';

export type EventDraft = Pick<CalendarEvent, 'title' | 'description' | 'kind' | 'groupId' | 'invitees' | 'start' | 'end' | 'reminder'>;

interface EventEditorProps {
  day: string;
  event?: CalendarEvent;
  groups: CalendarGroup[];
  userId: string;
  onClose: () => void;
  restoreFocus: () => void;
  onSave: (draft: EventDraft, id?: string) => void;
}

/** Prefill for a new event: `day` is a date (09:00–10:00) or a date and start time (one hour long). */
function defaultRange(day: string) {
  if (!day.includes('T')) return { start: day + 'T09:00', end: day + 'T10:00' };
  return { start: day, end: calendarInput(new Date(+new Date(day) + 60 * 60000)) };
}

export function EventEditor({ day, event, groups, userId, onClose, onSave, restoreFocus }: EventEditorProps) {
  const [draft, setDraft] = useState<EventDraft>(() => event ? {
    title: event.title, description: event.description, kind: event.kind, groupId: event.groupId,
    invitees: event.invitees, start: calendarInput(new Date(event.start)),
    end: event.end ? calendarInput(new Date(event.end)) : calendarInput(new Date(event.start)), reminder: event.reminder,
  } : { title: '', description: '', kind: 'reminder', groupId: '', invitees: [], ...defaultRange(day), reminder: 0 });
  const [scope, setScope] = useState(event?.groupId ? 'group' : 'personal');
  const [error, setError] = useState('');
  const [startError, setStartError] = useState('');
  const [dirty, setDirty] = useState(false);
  const saving = useRef(false);
  const meeting = draft.kind === 'meeting';
  const group = groups.find((item) => item.id === draft.groupId);
  const members = group?.members.filter((member) => member.userId !== userId) ?? [];
  const allSelected = members.length > 0 && members.every((member) => draft.invitees.includes(member.userId));

  function change(update: Partial<EventDraft>) {
    setDirty(true);
    setDraft((current) => ({ ...current, ...update }));
  }

  function close() {
    if (!dirty || window.confirm('Bỏ các thay đổi chưa lưu?')) onClose();
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving.current) return;
    const start = new Date(draft.start);
    const end = new Date(draft.end);
    if (!draft.title.trim()) { setError('Nhập tên sự kiện.'); return; }
    const unchangedStart = event && calendarInput(new Date(event.start)) === draft.start;
    if (!Number.isFinite(+start) || calendarInput(start) !== draft.start || (!unchangedStart && +start <= Date.now())) {
      setError('');
      setStartError(meeting ? 'Chọn thời điểm bắt đầu trong tương lai.' : 'Chọn thời hạn trong tương lai.');
      return;
    }
    if (meeting && (
      !Number.isFinite(+end) || calendarInput(end) !== draft.end || +end <= +start
    )) { setError('Kiểm tra thời gian. Giờ kết thúc phải sau giờ bắt đầu.'); return; }
    if (scope === 'group' && (!group || !draft.invitees.length || draft.invitees.some((id) => !members.some((member) => member.userId === id)))) {
      setError('Chọn nhóm và ít nhất một thành viên được mời.'); return;
    }
    saving.current = true;
    try {
      onSave({
        ...draft, title: draft.title.trim(), description: draft.description.trim(),
        start: start.toISOString(), end: meeting ? end.toISOString() : '',
      }, event?.id);
    } catch (reason) {
      saving.current = false;
      setError(reason instanceof Error ? reason.message : 'Không lưu được sự kiện.');
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="calendar-dialog calendar-editor" onCloseAutoFocus={(e) => { e.preventDefault(); restoreFocus(); }}>
        <DialogTitle className="calendar-dialog-title"><CalendarDays size={23} /> {event ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện'}</DialogTitle>
        <DialogDescription className="sr-only">Nhập thông tin và thời gian sự kiện.</DialogDescription>
        <form className="calendar-form" onSubmit={submit}>
          <label>Tên sự kiện <input required value={draft.title} onChange={(e) => change({ title: e.target.value })} /></label>
          <div className="calendar-field"><span>Phạm vi</span><div className="calendar-filters">
            <button type="button" disabled={Boolean(event)} aria-pressed={scope === 'personal'} onClick={() => {
              setScope('personal'); change({ kind: 'reminder', groupId: '', invitees: [] });
            }}><UserRound size={16} /> Cá nhân</button>
            <button type="button" disabled={Boolean(event)} aria-pressed={scope === 'group'} onClick={() => {
              setScope('group'); setDirty(true);
            }}><Users size={16} /> Nhóm</button>
          </div></div>
          <fieldset className="calendar-type"><legend>Loại sự kiện</legend>
            <button type="button" disabled={Boolean(event)} aria-pressed={!meeting} onClick={() => change({ kind: 'reminder' })}>
              <Bell size={23} /><span><strong>Nhắc nhở</strong><small>Nộp bài, công việc</small></span>
            </button>
            <button type="button" disabled={scope !== 'group' || Boolean(event)} aria-pressed={meeting} onClick={() => change({ kind: 'meeting' })}>
              <Video size={23} /><span><strong>Họp trực tuyến</strong><small>Liên kết phòng họp</small></span>
            </button>
          </fieldset>
          {scope === 'group' && <>
            <label>Nhóm <select value={draft.groupId} required disabled={Boolean(event)} onChange={(e) => change({ groupId: e.target.value, invitees: [] })}>
              <option value="">Chọn nhóm</option>
              {groups.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>
            <div className="calendar-field"><span>Người được mời</span>
              <details className="calendar-invitee-picker">
                <summary>{allSelected ? 'Tất cả thành viên nhóm' : draft.invitees.length ? draft.invitees.length + ' người được mời' : 'Chọn người được mời'}</summary>
                <fieldset className="calendar-invitees" aria-label="Người được mời">
                  {!members.length && <span>Chưa có thành viên để chọn.</span>}
                {members.length > 0 && <label><input type="checkbox" checked={allSelected} onChange={() => change({
                  invitees: allSelected ? [] : members.map((member) => member.userId),
                })} /> Tất cả thành viên nhóm</label>}
                {members.map((member) => <label key={member.userId}>
                  <input type="checkbox" checked={draft.invitees.includes(member.userId)} onChange={(e) => change({
                    invitees: e.target.checked ? [...draft.invitees, member.userId] : draft.invitees.filter((id) => id !== member.userId),
                  })} /> {member.name}
                </label>)}
                </fieldset>
              </details>
            </div>
          </>}
          <label>{meeting ? 'Bắt đầu' : 'Hạn đến'} <input type="datetime-local" required value={draft.start}
            aria-invalid={Boolean(startError)} aria-describedby={startError ? 'calendar-start-error' : undefined}
            onInvalid={() => setStartError(meeting ? 'Nhập thời điểm bắt đầu hợp lệ.' : 'Nhập thời hạn hợp lệ.')}
            onChange={(e) => { setStartError(''); change({ start: e.target.value }); }} /></label>
          {startError && <p id="calendar-start-error" className="calendar-error" role="alert">{startError}</p>}
          {meeting && <label>Kết thúc <input type="datetime-local" required value={draft.end} onChange={(e) => change({ end: e.target.value })} /></label>}
          <div className="calendar-field"><span>Múi giờ</span><small>{Intl.DateTimeFormat().resolvedOptions().timeZone}</small></div>
          <label>Nhắc lịch <select value={draft.reminder} onChange={(e) => change({ reminder: Number(e.target.value) })}>
            {reminderOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Mô tả <textarea placeholder="Nhập mô tả sự kiện…" rows={2} value={draft.description} onChange={(e) => change({ description: e.target.value })} /></label>
          {meeting && <div className="calendar-callout"><Video size={22} /><span><strong>Liên kết với phòng họp UTH CHAT</strong><small>Phòng họp và lời mời đang dùng dữ liệu mô phỏng.</small></span></div>}
          {error && <p className="calendar-error" role="alert">{error}</p>}
          <footer className="calendar-actions">
            <button type="button" onClick={close}>Hủy</button>
            <button className="calendar-primary" disabled={!import.meta.env.DEV} type="submit">{event ? 'Lưu thay đổi' : 'Tạo sự kiện'}</button>
          </footer>
          {!import.meta.env.DEV && <p role="status">Chưa kết nối dịch vụ Lịch.</p>}
        </form>
      </DialogContent>
    </Dialog>
  );
}
