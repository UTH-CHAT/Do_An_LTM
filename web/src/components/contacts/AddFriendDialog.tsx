import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, Search, ShieldOff, Undo2, UserCheck, UserPlus, X } from 'lucide-react';
import {
  UTH_CONTACT_EMAIL_DOMAIN,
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
  /** Email chuyển sang từ trang chủ, chỉ dùng cho lần mở đầu tiên. */
  initialEmail?: string;
  contacts: ContactPerson[];
  onOpenChange: (open: boolean) => void;
  onSendRequest: (person: ContactPerson) => void;
  onRevokeRequest: (person: ContactPerson) => void;
  onAcceptRequest: (person: ContactPerson) => void;
  onUnblock: (person: ContactPerson) => void;
}

const primaryButton =
  'h-10 w-full gap-1.5 rounded-lg bg-[#0B6B4C] px-4 text-[16px] font-semibold text-white hover:bg-[#084F38] dark:bg-[#0B6B4C] dark:text-white dark:hover:bg-[#0d7d59]';
const outlineButton =
  'h-10 w-full gap-1.5 rounded-lg border-[#D9E2E5] px-4 text-[16px] font-semibold text-[#4D5F6B] hover:bg-[#E9EEF0] dark:border-[#2a303c] dark:bg-transparent dark:text-[#cbd5e1] dark:hover:bg-[#1b1f27]';

export function AddFriendDialog({
  open,
  initialEmail,
  contacts,
  onOpenChange,
  onSendRequest,
  onRevokeRequest,
  onAcceptRequest,
  onUnblock,
}: AddFriendDialogProps) {
  const [emailInput, setEmailInput] = useState(initialEmail ?? '');
  const [error, setError] = useState<string | null>(null);
  const [searchedEmail, setSearchedEmail] = useState<string | null>(() => {
    const result = validateUthContactEmail(initialEmail ?? '');
    return result.valid ? result.normalized : null;
  });

  useEffect(() => {
    if (open) return;
    setEmailInput('');
    setError(null);
    setSearchedEmail(null);
  }, [open]);

  const person = searchedEmail
    ? contacts.find((contact) => contact.email.toLowerCase() === searchedEmail)
    : undefined;

  const changeInput = (value: string) => {
    setEmailInput(value);
    setError(null);
    setSearchedEmail(null);
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateUthContactEmail(emailInput);
    setError(result.error);
    setSearchedEmail(result.valid ? result.normalized : null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-24px)] max-w-[420px] gap-4 rounded-2xl border border-[#D9E2E5] bg-white p-5 text-[#0F2430] dark:border-[#232730] dark:bg-[#121418] dark:text-[#f1f3f7]">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-bold">Thêm bạn</DialogTitle>
          <DialogDescription className="text-[16px] text-[#4D5F6B] dark:text-[#9aa3b2]">
            Nhập email trường có đuôi {UTH_CONTACT_EMAIL_DOMAIN}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSearch} noValidate className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Input
              autoFocus
              type="email"
              inputMode="email"
              autoComplete="off"
              value={emailInput}
              onChange={(event) => changeInput(event.target.value)}
              placeholder={`ten${UTH_CONTACT_EMAIL_DOMAIN}`}
              aria-label="Email trường của người cần tìm"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'add-friend-error' : undefined}
              className="h-11 rounded-lg border-[#D9E2E5] bg-white pr-10 text-[18px] text-[#0F2430] placeholder:text-[#6b7b86] dark:border-[#2a303c] dark:bg-[#1b1f27] dark:text-[#f1f3f7] dark:placeholder:text-[#7a8494]"
            />
            {emailInput && (
              <button
                type="button"
                aria-label="Xóa email đã nhập"
                onClick={() => changeInput('')}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#4D5F6B] hover:bg-[#E9EEF0] dark:text-[#9aa3b2] dark:hover:bg-[#232730]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Button type="submit" className={`${primaryButton} h-11 w-auto shrink-0`}>
            <Search className="h-4 w-4" />
            Tìm
          </Button>
        </form>

        {error && (
          <p
            id="add-friend-error"
            role="alert"
            className="flex items-start gap-2 text-[16px] font-medium text-[#C62828] dark:text-red-400"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
        )}

        {searchedEmail && (
          <div aria-live="polite" className="border-t border-[#D9E2E5] pt-4 dark:border-[#232730]">
            {person ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[17px] font-bold text-white"
                    style={{ backgroundColor: person.avatarColor }}
                  >
                    {person.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="break-words text-[18px] font-semibold">{person.fullName}</p>
                    <p className="text-[15.5px] text-[#4D5F6B] dark:text-[#9aa3b2]">
                      {person.role} · {person.department}
                    </p>
                    <p className="break-all text-[15.5px] text-[#4D5F6B] dark:text-[#9aa3b2]">
                      {person.email}
                    </p>
                  </div>
                </div>

                {person.status === 'none' && (
                  <Button type="button" onClick={() => onSendRequest(person)} className={primaryButton}>
                    <UserPlus className="h-4 w-4" />
                    Kết bạn
                  </Button>
                )}
                {person.status === 'received' && (
                  <Button type="button" onClick={() => onAcceptRequest(person)} className={primaryButton}>
                    <Check className="h-4 w-4" />
                    Đồng ý kết bạn
                  </Button>
                )}
                {person.status === 'sent' && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onRevokeRequest(person)}
                    className={outlineButton}
                  >
                    <Undo2 className="h-4 w-4" />
                    Thu hồi lời mời
                  </Button>
                )}
                {person.status === 'blocked' && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onUnblock(person)}
                    className={outlineButton}
                  >
                    <ShieldOff className="h-4 w-4" />
                    Bỏ chặn
                  </Button>
                )}
                {person.status === 'friend' && (
                  <p className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#E8F6EE] text-[16px] font-semibold text-[#0B6B4C] dark:bg-[#1b1f27] dark:text-[#5eead4]">
                    <UserCheck className="h-4 w-4" />
                    Hai bạn đã là bạn bè
                  </p>
                )}
              </div>
            ) : (
              <div className="py-3 text-center">
                <p className="text-[17px] font-semibold">Không tìm thấy tài khoản này</p>
                <p className="mt-1 break-words text-[16px] text-[#4D5F6B] dark:text-[#9aa3b2]">
                  Kiểm tra lại email {searchedEmail}
                </p>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
