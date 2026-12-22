import { Bell, CalendarDays, Clock, MessageCircle, Pencil, Trash2, UserRound, Users, Video } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { eventState, eventTime, reminderLabel, type CalendarEvent, type CalendarGroup } from '@/data/calendarFixture';

const statusLabels = {
  cancelled: 'Đã hủy', due: 'Đã đến hạn', pending: 'Sắp đến hạn',
  ended: 'Đã kết thúc', expired: 'Đã qua giờ họp', live: 'Đang diễn ra',
  waiting: 'Đến giờ họp', upcoming: 'Sắp diễn ra',
};

function eventDate(event: CalendarEvent) {
  return new Date(event.start).toLocaleDateString('vi-VN', { dateStyle: 'full' });
}

interface DetailProps {
  event: CalendarEvent;
  group?: CalendarGroup;
  now: Date;
  userId: string;
  onClose: () => void;
  restoreFocus: () => void;
  onEdit: () => void;
  onCancel: () => void;
  onOpenChat: () => void;
  onRoom: () => void;
}

export function EventDetailModal({ event, group, now, userId, onClose, restoreFocus, onEdit, onCancel, onOpenChat, onRoom }: DetailProps) {
  const meeting = event.kind === 'meeting';
  const TypeIcon = meeting ? Video : Bell;
  const status = eventState(event, now);
  const host = event.organizerId === userId;
  const manage = host && ['pending', 'due', 'upcoming', 'waiting'].includes(status);
  const roomAction = status === 'live' || (host && status === 'waiting');
  const invitees = group?.members.filter((member) => event.invitees.includes(member.userId)) ?? [];
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="calendar-dialog" onCloseAutoFocus={(e) => { e.preventDefault(); restoreFocus(); }}>
        <DialogTitle className="calendar-dialog-title"><CalendarDays size={23} /> Chi tiết sự kiện</DialogTitle>
        <DialogDescription className="sr-only">Thông tin sự kiện và các thao tác được phép.</DialogDescription>
        <div className="calendar-detail">
          <span className="calendar-badge"><TypeIcon size={18} /> {meeting ? 'Họp trực tuyến' : 'Nhắc nhở'}</span>
          <h2>{event.title}</h2>
          <span className="calendar-badge" data-neutral={['cancelled', 'ended', 'expired', 'due'].includes(status)}>{statusLabels[status]}</span>
          <ul className="calendar-facts">
            <li><CalendarDays /> {eventDate(event)}</li>
            <li><Clock /> {meeting ? '' : 'Hạn đến: '}{eventTime(event)}</li>
            {group && <li><Users /> {group.name}</li>}
            <li><UserRound /> {event.organizerName}</li>
            {group && <li><Users /> <span>{invitees.length} người được mời <small>{invitees.map((member) => member.name).join(', ')}</small></span></li>}
            <li><Bell /> {reminderLabel(event.reminder)}</li>
          </ul>
          {event.description && <div className="calendar-description"><strong>Mô tả</strong><p>{event.description}</p></div>}
          {(status === 'upcoming' || status === 'waiting') && <div className="calendar-callout calendar-neutral"><Clock size={20} />
            <span><strong>{status === 'upcoming' ? 'Cuộc họp chưa bắt đầu' : host ? 'Phòng họp chưa mở' : 'Đang chờ người tổ chức'}</strong>
              <small>{status === 'upcoming' ? 'Người tổ chức có thể mở phòng khi đến giờ.' : 'Phòng họp hiện dùng dữ liệu mô phỏng.'}</small></span>
          </div>}
          {!meeting && event.reminder > 0 && !event.cancelled && <div className="calendar-callout"><Bell size={20} />
            <span><strong>Đã thiết lập nhắc lịch</strong><small>{reminderLabel(event.reminder)} · Dữ liệu mô phỏng</small></span>
          </div>}
          {group && <button className="calendar-chat-link" onClick={onOpenChat}><MessageCircle size={17} /> Mở cuộc trò chuyện nhóm</button>}
        </div>
        <footer className="calendar-actions">
          {manage && <button className="calendar-danger" onClick={onCancel}><Trash2 size={16} /> Hủy sự kiện</button>}
          <button onClick={onClose}>Đóng</button>
          {manage && <button className={roomAction ? '' : 'calendar-primary'} onClick={onEdit}><Pencil size={16} /> Chỉnh sửa sự kiện</button>}
          {roomAction && <button className="calendar-primary" onClick={onRoom}><Video size={16} /> {status === 'live' ? 'Tham gia cuộc họp' : 'Bắt đầu cuộc họp'}</button>}
        </footer>
      </DialogContent>
    </Dialog>
  );
}

export function CalendarEventCard({ event, groupName, now, onOpen }: {
  event: CalendarEvent; groupName: string; now: Date; onOpen: () => void;
}) {
  return (
    <article className="calendar-event-card">
      <span className="calendar-badge"><CalendarDays size={17} /> {event.activity}</span>
      {event.remindedAt && !event.cancelled && <span className="calendar-badge"><Bell size={14} /> Đã nhắc lịch trên trình duyệt</span>}
      <h3>{event.title}</h3>
      <ul className="calendar-facts">
        <li>{event.kind === 'meeting' ? <Video /> : <Bell />} {event.kind === 'meeting' ? 'Họp trực tuyến' : 'Nhắc nhở'} · {statusLabels[eventState(event, now)]}</li>
        <li><CalendarDays /> {eventDate(event)}</li>
        <li><Clock /> {eventTime(event)}</li>
        <li><Users /> {groupName}</li>
        <li><Bell /> {reminderLabel(event.reminder)}</li>
      </ul>
      <button className="calendar-primary" onClick={onOpen}>Xem chi tiết sự kiện</button>
      <small>Dữ liệu sự kiện mô phỏng</small>
    </article>
  );
}
