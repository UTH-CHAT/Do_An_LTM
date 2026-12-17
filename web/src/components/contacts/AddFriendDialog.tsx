import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, Search, UserCheck, UserPlus, Undo2 } from 'lucide-react';
import {
  validateUthContactEmail,
  type ContactPerson,
} from '@/data/contacts';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';

interface AddFriendDialogProps {
  open: boolean;
  contacts: ContactPerson[];
  onOpenChange: (open: boolean) => void;
  onSendRequest: (contactId: string) => void;
  onRevokeRequest: (contactId: string) => void;
  onAcceptRequest: (contactId: string) => void;
}

const SAMPLE_EMAILS = ['duyen.tm24511215@uth.edu.vn', 'khoa.nv@uth.edu.vn'];

export function AddFriendDialog({
  open,
  contacts,
  onOpenChange,
  onSendRequest,
  onRevokeRequest,
  onAcceptRequest,
}: AddFriendDialogProps) {
  const [emailInput, setEmailInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [searchedEmail, setSearchedEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setEmailInput('');
      setError(null);
      setSearchedEmail(null);
    }
  }, [open]);

  const foundContact = searchedEmail
    ? contacts.find((c) => c.email.toLowerCase() === searchedEmail) ?? null
    : null;

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateUthContactEmail(emailInput);
    if (!result.valid) {
      setError(result.error);
      setSearchedEmail(null);
      return;
    }
    setError(null);
    setSearchedEmail(result.normalized);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl border border-[#D9E2E5] bg-white p-6 text-[#0F2430]">
        <DialogHeader className="text-left">
          <DialogTitle className="text-lg font-bold text-[#0F2430]">
            Thêm bạn
          </DialogTitle>
          <DialogDescription className="text-sm text-[#4D5F6B]">
            Nhập email trường đuôi <strong className="text-[#056A60]">@uth.edu.vn</strong> để tìm
            sinh viên, giảng viên hoặc nhân viên UTH.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSearch} className="mt-2 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4D5F6B]" />
              <Input
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="ten@uth.edu.vn"
                aria-label="Email UTH cần tìm"
                className="h-10 border-[#D9E2E5] pl-9 text-sm text-[#0F2430] placeholder:text-[#4D5F6B]/70 focus-visible:ring-[#056A60]"
              />
            </div>
            <Button
              type="submit"
              className="h-10 shrink-0 bg-[#056A60] px-4 text-sm font-semibold text-white hover:bg-[#0B8578]"
            >
              Tìm kiếm
            </Button>
          </div>

          {/* Gợi ý nhanh để thử */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#4D5F6B]">
            <span>Email mẫu:</span>
            {SAMPLE_EMAILS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setEmailInput(sample);
                  setError(null);
                  setSearchedEmail(sample);
                }}
                className="rounded-md border border-[#D9E2E5] bg-[#E9EEF0]/60 px-2 py-0.5 text-[11px] font-medium text-[#056A60] transition-colors hover:bg-[#DFF1EE]"
              >
                {sample}
              </button>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#C62828]/25 bg-[#C62828]/5 px-3 py-2.5 text-xs font-medium text-[#C62828]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </form>

        {/* Kết quả tìm kiếm */}
        {searchedEmail && (
          <div className="mt-3 border-t border-[#D9E2E5] pt-4">
            {foundContact ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D9E2E5] bg-[#F8FAFB] p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: foundContact.avatarColor }}
                  >
                    {foundContact.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#0F2430]">
                      {foundContact.fullName}
                    </p>
                    <p className="truncate text-xs text-[#4D5F6B]">
                      {foundContact.role} · {foundContact.department}
                    </p>
                    <p className="truncate text-xs text-[#056A60]">
                      {foundContact.email}
                      {foundContact.studentId ? ` · MSSV: ${foundContact.studentId}` : ''}
                    </p>
                  </div>
                </div>

                <div className="shrink-0">
                  {foundContact.status === 'none' && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onSendRequest(foundContact.id)}
                      className="h-9 gap-1.5 bg-[#056A60] px-3 text-xs font-semibold text-white hover:bg-[#0B8578]"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Kết bạn
                    </Button>
                  )}

                  {foundContact.status === 'sent' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onRevokeRequest(foundContact.id)}
                      className="h-9 gap-1.5 border-[#D9E2E5] text-xs font-medium text-[#4D5F6B] hover:bg-[#E9EEF0]"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      Thu hồi
                    </Button>
                  )}

                  {foundContact.status === 'received' && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onAcceptRequest(foundContact.id)}
                      className="h-9 gap-1.5 bg-[#056A60] px-3 text-xs font-semibold text-white hover:bg-[#0B8578]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Đồng ý
                    </Button>
                  )}

                  {foundContact.status === 'friend' && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#DFF1EE] px-2.5 py-1.5 text-xs font-semibold text-[#056A60]">
                      <UserCheck className="h-3.5 w-3.5" />
                      Bạn bè
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#D9E2E5] px-4 py-6 text-center">
                <p className="text-sm font-medium text-[#0F2430]">
                  Không tìm thấy người dùng
                </p>
                <p className="mt-1 text-xs text-[#4D5F6B]">
                  Không có tài khoản nào khớp với email <strong>{searchedEmail}</strong>.
                </p>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
