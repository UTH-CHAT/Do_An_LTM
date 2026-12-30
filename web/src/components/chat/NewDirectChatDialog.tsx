import { useEffect, useMemo, useState } from 'react';
import { Loader2, MessageSquarePlus, Search, Users } from 'lucide-react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  USER_STATUS_LABEL,
  directoryUsers,
  type DirectoryUser,
  type UserStatus,
} from '@/data/mockChat';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/utils';
import {
  getInitialsFromName,
  pickAvatarKind,
  searchUsers,
} from '@/services/conversations';

export interface NewDirectChatDialogProps {
  open: boolean;
  useApiUsers?: boolean;
  existingDirectUserIds: Set<string>;
  onOpenChange: (open: boolean) => void;
  onSelectUser: (user: DirectoryUser) => void;
  onSwitchToCreateGroup: () => void;
}

const statusDotClasses: Record<UserStatus, string> = {
  online: 'bg-emerald-500',
  busy: 'bg-amber-500',
  offline: 'bg-slate-400',
};

export function NewDirectChatDialog({
  open,
  useApiUsers = false,
  existingDirectUserIds,
  onOpenChange,
  onSelectUser,
  onSwitchToCreateGroup,
}: NewDirectChatDialogProps) {
  const [query, setQuery] = useState('');
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [apiUsers, setApiUsers] = useState<DirectoryUser[]>([]);
  const [searching, setSearching] = useState(false);
  const debouncedQuery = useDebounce(query, 200);

  useEffect(() => {
    if (!useApiUsers || !open) return;
    const trimmed = debouncedQuery.trim();
    if (trimmed.length < 2) {
      setApiUsers([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    searchUsers(trimmed, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setApiUsers(
          items.map((item) => ({
            id: item.id,
            name: item.displayName || item.identifier,
            initials: getInitialsFromName(item.displayName || item.identifier),
            avatarKind: pickAvatarKind(item.id),
            title: 'Sinh viên',
            studentCode: item.identifier,
            email: item.identifier,
            department: 'UTH',
            status: 'online' as const,
          })),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setApiUsers([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setSearching(false);
      });
    return () => controller.abort();
  }, [debouncedQuery, open, useApiUsers]);

  const filteredUsers = useMemo(() => {
    if (useApiUsers) return apiUsers;
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return directoryUsers;
    return directoryUsers.filter((user) =>
      `${user.name} ${user.studentCode} ${user.email} ${user.department}`
        .toLowerCase()
        .includes(q),
    );
  }, [apiUsers, debouncedQuery, useApiUsers]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setQuery('');
      setPendingUserId(null);
    }
    onOpenChange(nextOpen);
  }

  function handleChoose(user: DirectoryUser) {
    if (pendingUserId) return;
    if (existingDirectUserIds.has(user.id)) {
      onSelectUser(user);
      handleOpenChange(false);
      return;
    }

    setPendingUserId(user.id);
    window.setTimeout(() => {
      onSelectUser(user);
      setPendingUserId(null);
      setQuery('');
      onOpenChange(false);
    }, 180);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg p-5 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-uth-deep dark:text-uth-line" aria-hidden="true" />
            Cuộc trò chuyện mới
          </DialogTitle>
          <DialogDescription>
            Tìm theo họ tên, mã số sinh viên hoặc email UTH để bắt đầu trò chuyện 1-1.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm tên, MSSV (vd: 225112...) hoặc email..."
            aria-label="Tìm kiếm người dùng UTH"
            className="pl-10"
            autoFocus
          />
        </div>

        <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
          {searching ? (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              Đang tìm kiếm...
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-10 text-center">
              <Search className="mb-2 h-8 w-8 text-muted-foreground/60" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">
                {useApiUsers && debouncedQuery.trim().length < 2
                  ? 'Nhập tối thiểu 2 ký tự để tìm người dùng'
                  : 'Không tìm thấy người dùng phù hợp'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Thử tìm lại với họ tên, mã sinh viên hoặc email @ut.edu.vn khác.
              </p>
            </div>
          ) : (
            filteredUsers.map((user) => {
              const hasExisting = existingDirectUserIds.has(user.id);
              const isLoading = pendingUserId === user.id;

              return (
                <button
                  key={user.id}
                  type="button"
                  disabled={Boolean(pendingUserId)}
                  onClick={() => handleChoose(user)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border border-transparent p-2.5 text-left transition-colors hover:border-uth-line/50 hover:bg-uth-mint-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line disabled:opacity-60 dark:hover:bg-uth-deeper/50',
                  )}
                >
                  <div className="relative shrink-0">
                    <AvatarBadge kind={user.avatarKind} initials={user.initials} size="small" />
                    <span
                      title={USER_STATUS_LABEL[user.status]}
                      className={cn(
                        'absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-card',
                        statusDotClasses[user.status],
                      )}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-foreground">
                        {user.name}
                      </span>
                      {hasExisting && (
                        <Badge variant="outline" className="shrink-0 px-2 py-0 text-[11px]">
                          Đã có hội thoại
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {user.department} · {user.studentCode}
                    </p>
                    <p className="truncate text-xs text-muted-foreground/80">
                      {user.email} · {USER_STATUS_LABEL[user.status]}
                    </p>
                  </div>

                  {isLoading && (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-uth-deep" aria-hidden="true" />
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border pt-3">
          <span className="text-xs text-muted-foreground">
            Cần trao đổi nhiều người?
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              handleOpenChange(false);
              onSwitchToCreateGroup();
            }}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            Tạo nhóm Chat
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
