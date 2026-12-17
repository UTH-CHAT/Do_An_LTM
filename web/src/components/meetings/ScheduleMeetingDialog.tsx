import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { JoinPolicy, MeetingItem } from '@/data/meetings';

export interface ScheduleMeetingFormValues {
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  joinPolicy: JoinPolicy;
  invitedUserIds: string[];
}

export interface ScheduleMeetingDialogProps {
  open: boolean;
  editingMeeting: MeetingItem | null;
  onClose: () => void;
  onSave: (values: ScheduleMeetingFormValues, editingId?: string) => void;
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

export function ScheduleMeetingDialog({
  open,
  editingMeeting,
  onClose,
  onSave,
}: ScheduleMeetingDialogProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayIso);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [requireApproval, setRequireApproval] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingMeeting) {
      setTitle(editingMeeting.title);
      setDescription(editingMeeting.description);
      setDate(editingMeeting.date);
      setStartTime(editingMeeting.startTime);
      setEndTime(editingMeeting.endTime);
      setRequireApproval(editingMeeting.joinPolicy === 'approval');
    } else {
      setTitle('');
      setDescription('');
      setDate(getTodayIso());
      setStartTime('09:00');
      setEndTime('10:00');
      setRequireApproval(true);
    }
    setError(null);
  }, [open, editingMeeting]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Vui lòng nhập tên buổi họp.');
      return;
    }
    if (!date || !startTime || !endTime) {
      setError('Vui lòng chọn đầy đủ ngày, giờ bắt đầu và giờ kết thúc.');
      return;
    }
    if (endTime <= startTime) {
      setError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }

    setError(null);
    onSave(
      {
        title: trimmedTitle,
        description: description.trim(),
        date,
        startTime,
        endTime,
        joinPolicy: requireApproval ? 'approval' : 'direct',
        invitedUserIds: editingMeeting?.invitedUserIds ?? [],
      },
      editingMeeting?.id,
    );
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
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
            {editingMeeting ? 'Sửa lịch họp' : 'Hẹn lịch họp'}
          </DialogTitle>
          <DialogDescription className="text-[16px]" style={{ color: 'var(--meet-text-secondary)' }}>
            Nhập thông tin buổi họp. Chỉ tài khoản @ut.edu.vn được tham gia.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="schedule-title"
              className="text-[16px] font-medium"
              style={{ color: 'var(--meet-text)' }}
            >
              Tên buổi họp
            </label>
            <Input
              id="schedule-title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ví dụ: Họp nhóm đồ án Lập trình mạng"
              className="h-11 border-[#CBD8D1] text-[16px] dark:border-[#232730] dark:bg-[#1b1f27] dark:text-[#f1f3f7]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="schedule-date"
              className="text-[16px] font-medium"
              style={{ color: 'var(--meet-text)' }}
            >
              Ngày họp
            </label>
            <Input
              id="schedule-date"
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (error) setError(null);
              }}
              className="h-11 border-[#CBD8D1] text-[16px] dark:border-[#232730] dark:bg-[#1b1f27] dark:text-[#f1f3f7]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="schedule-start"
                className="text-[16px] font-medium"
                style={{ color: 'var(--meet-text)' }}
              >
                Bắt đầu
              </label>
              <Input
                id="schedule-start"
                type="time"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  if (error) setError(null);
                }}
                className="h-11 border-[#CBD8D1] text-[16px] dark:border-[#232730] dark:bg-[#1b1f27] dark:text-[#f1f3f7]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="schedule-end"
                className="text-[16px] font-medium"
                style={{ color: 'var(--meet-text)' }}
              >
                Kết thúc
              </label>
              <Input
                id="schedule-end"
                type="time"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  if (error) setError(null);
                }}
                className="h-11 border-[#CBD8D1] text-[16px] dark:border-[#232730] dark:bg-[#1b1f27] dark:text-[#f1f3f7]"
              />
            </div>
          </div>

          <label
            htmlFor="schedule-approval"
            className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[#CBD8D1] bg-[#F4F7F5] px-3.5 py-2.5 text-[16px] font-medium dark:border-[#232730] dark:bg-[#1b1f27]"
            style={{ color: 'var(--meet-text)' }}
          >
            <input
              id="schedule-approval"
              type="checkbox"
              checked={requireApproval}
              onChange={(e) => setRequireApproval(e.target.checked)}
              className="h-5 w-5 accent-[#0B6B4C]"
            />
            <span>Duyệt người trước khi cho vào</span>
          </label>

          {error && (
            <p className="flex items-start gap-2 rounded-lg border border-[#F2B21D] bg-[#FFF1CC] px-3 py-2 text-[16px] font-medium text-[#14231D] dark:border-[#b45309] dark:bg-[#1f1a10] dark:text-[#fde68a]">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#8A5A00] dark:text-[#f59e0b]" strokeWidth={2} />
              <span>{error}</span>
            </p>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="min-h-[44px] border-[#CBD8D1] text-[16px] font-medium text-[#14231D] dark:border-[#2a303c] dark:bg-transparent dark:text-[#f1f3f7] dark:hover:bg-[#1b1f27]"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              className="min-h-[44px] bg-[var(--meet-primary)] text-[16px] font-semibold text-white hover:bg-[var(--meet-primary-hover)]"
            >
              Lưu lịch
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
