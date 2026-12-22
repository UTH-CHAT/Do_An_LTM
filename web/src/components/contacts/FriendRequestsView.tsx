import { Check, Inbox, Send, Undo2, X } from 'lucide-react';
import type { ContactPerson } from '@/data/contacts';
import { Button } from '../ui/button';

interface FriendRequestsViewProps {
  receivedRequests: ContactPerson[];
  sentRequests: ContactPerson[];
  onAccept: (contactId: string) => void;
  onReject: (contactId: string) => void;
  onRevoke: (contactId: string) => void;
}

export function FriendRequestsView({
  receivedRequests,
  sentRequests,
  onAccept,
  onReject,
  onRevoke,
}: FriendRequestsViewProps) {
  return (
    <div className="space-y-7">
      {/* Lời mời đã nhận */}
      <section aria-label="Lời mời đã nhận" className="space-y-3">
        <h2 className="text-[16px] font-semibold text-[#0F2430]">
          Lời mời đã nhận ({receivedRequests.length})
        </h2>

        {receivedRequests.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#D9E2E5] bg-white px-6 py-10 text-center">
            <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-[#DFF1EE] text-[#056A60]">
              <Inbox className="h-5 w-5" />
            </div>
            <p className="text-[16px] font-semibold text-[#0F2430]">
              Không có lời mời kết bạn nào
            </p>
            <p className="mt-1 text-[14px] text-[#4D5F6B]">
              Khi có sinh viên, giảng viên hoặc nhân viên UTH gửi lời mời, thông tin sẽ xuất hiện tại đây.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {receivedRequests.map((person) => (
              <article
                key={person.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#D9E2E5] bg-white p-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                      style={{ backgroundColor: person.avatarColor }}
                    >
                      {person.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[17px] font-semibold text-[#0F2430]">
                        {person.fullName}
                      </p>
                      <p className="truncate text-[14px] text-[#4D5F6B]">
                        {person.role} · {person.department}
                      </p>
                      <p className="mt-0.5 truncate text-[13px] text-[#4D5F6B]">
                        {person.email}
                      </p>
                    </div>
                  </div>

                  {person.requestNote && (
                    <p className="rounded-lg border border-[#D9E2E5] bg-[#E9EEF0]/55 px-3 py-2 text-[14px] leading-relaxed text-[#0F2430]">
                      {person.requestNote}
                    </p>
                  )}
                </div>

                <div className="space-y-2.5">
                  {person.requestTime && (
                    <p className="text-[13px] text-[#4D5F6B]">{person.requestTime}</p>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => onReject(person.id)}
                      className="h-9 gap-1.5 border-[#D9E2E5] bg-white text-[14px] font-semibold text-[#4D5F6B] hover:bg-[#E9EEF0] hover:text-[#0F2430]"
                    >
                      <X className="h-3.5 w-3.5" />
                      Từ chối
                    </Button>
                    <Button
                      type="button"
                      onClick={() => onAccept(person.id)}
                      className="h-9 gap-1.5 bg-[#056A60] text-[14px] font-semibold text-white hover:bg-[#0B8578]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Đồng ý
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Lời mời đã gửi */}
      <section aria-label="Lời mời đã gửi" className="space-y-3">
        <h2 className="text-[16px] font-semibold text-[#0F2430]">
          Lời mời đã gửi ({sentRequests.length})
        </h2>

        {sentRequests.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#D9E2E5] bg-white px-6 py-10 text-center">
            <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-[#DFF1EE] text-[#056A60]">
              <Send className="h-5 w-5" />
            </div>
            <p className="text-[16px] font-semibold text-[#0F2430]">
              Chưa có lời mời đã gửi
            </p>
            <p className="mt-1 text-[14px] text-[#4D5F6B]">
              Các lời mời kết bạn bạn gửi qua email @ut.edu.vn sẽ hiển thị tại đây.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sentRequests.map((person) => (
              <article
                key={person.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#D9E2E5] bg-white p-4"
              >
                <div className="flex items-start gap-3">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: person.avatarColor }}
                  >
                    {person.initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px] font-semibold text-[#0F2430]">
                      {person.fullName}
                    </p>
                    <p className="truncate text-[14px] text-[#4D5F6B]">
                      {person.role} · {person.department}
                    </p>
                    <p className="mt-0.5 truncate text-[13px] text-[#4D5F6B]">
                      {person.email}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <p className="text-[13px] text-[#4D5F6B]">
                    Đã gửi {person.requestTime ?? 'vừa xong'}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onRevoke(person.id)}
                    className="h-9 w-full gap-1.5 border-[#D9E2E5] bg-white text-[14px] font-semibold text-[#4D5F6B] hover:bg-[#E9EEF0] hover:text-[#0F2430]"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Thu hồi
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
