import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Check, Loader2, Search, Users, X } from 'lucide-react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { Badge } from '@/components/ui/badge';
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
import { directoryUsers, type DirectoryUser } from '@/data/mockChat';
import { MAX_GROUP_MEMBERS } from '@/data/groupMembership';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/utils';
import {
  getInitialsFromName,
  pickAvatarKind,
  searchUsers,
} from '@/services/conversations';

export interface CreateGroupPayload {
  name: string;
  description: string;
  avatarUrl?: string;
  members: DirectoryUser[];
}

export interface CreateGroupDialogProps {
  open: boolean;
  useApiUsers?: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateGroup: (payload: CreateGroupPayload) => void;
}

export function CreateGroupDialog({
  open,
  useApiUsers = false,
  onOpenChange,
  onCreateGroup,
}: CreateGroupDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedApiMap, setSelectedApiMap] = useState<Record<string, DirectoryUser>>({});
  const [apiUsers, setApiUsers] = useState<DirectoryUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const debouncedSearch = useDebounce(search, 200);

  useEffect(() => {
    if (!useApiUsers || !open) return;
    const trimmed = debouncedSearch.trim();
    if (trimmed.length < 2) {
      setApiUsers([]);
      return;
    }
    const controller = new AbortController();
    searchUsers(trimmed, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        const mapped = items.map((item) => ({
          id: item.id,
          name: item.displayName || item.identifier,
          initials: getInitialsFromName(item.displayName || item.identifier),
          avatarKind: pickAvatarKind(item.id),
          title: 'Sinh viên',
          studentCode: item.identifier,
          email: item.identifier,
          department: 'UTH',
          status: 'online' as const,
        }));
        setApiUsers(mapped);
        setSelectedApiMap((prev) => {
          const next = { ...prev };
          for (const user of mapped) next[user.id] = user;
          return next;
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setApiUsers([]);
      });
    return () => controller.abort();
  }, [debouncedSearch, open, useApiUsers]);

  const selectedUsers = useMemo(
    () =>
      useApiUsers
        ? selectedIds.map((id) => selectedApiMap[id]).filter((u): u is DirectoryUser => Boolean(u))
        : directoryUsers.filter((user) => selectedIds.includes(user.id)),
    [selectedApiMap, selectedIds, useApiUsers],
  );

  const filteredUsers = useMemo(() => {
    if (useApiUsers) return apiUsers;
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return directoryUsers;
    return directoryUsers.filter((user) =>
      `${user.name} ${user.studentCode} ${user.email} ${user.department}`
        .toLowerCase()
        .includes(q),
    );
  }, [apiUsers, debouncedSearch, useApiUsers]);

  function resetForm() {
    setName('');
    setDescription('');
    setAvatarUrl(undefined);
    setSearch('');
    setSelectedIds([]);
    setSelectedApiMap({});
    setApiUsers([]);
    setError(null);
    setSubmitting(false);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  }

  function toggleMember(userId: string) {
    if (!selectedIds.includes(userId) && selectedIds.length >= MAX_GROUP_MEMBERS - 1) {
      setError(`Nhóm chỉ hỗ trợ tối đa ${MAX_GROUP_MEMBERS} thành viên (bao gồm bạn).`);
      return;
    }
    setError(null);
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError('Vui lòng nhập tên nhóm (tối thiểu 2 ký tự).');
      return;
    }
    if (selectedUsers.length < 2) {
      setError('Vui lòng chọn ít nhất 2 thành viên để tạo nhóm.');
      return;
    }

    setError(null);
    setSubmitting(true);
    window.setTimeout(() => {
      onCreateGroup({
        name: cleanName,
        description: description.trim(),
        avatarUrl,
        members: selectedUsers,
      });
      resetForm();
      onOpenChange(false);
    }, 220);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto p-5 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-uth-deep dark:text-uth-line" aria-hidden="true" />
            Tạo nhóm Chat mới
          </DialogTitle>
          <DialogDescription>
            Đặt tên nhóm, chọn ảnh đại diện và thêm ít nhất 2 thành viên UTH.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Chọn ảnh đại diện nhóm"
                className="group relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-uth-line bg-uth-mint-soft text-uth-deep transition-colors hover:border-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Xem trước ảnh nhóm"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Camera className="h-6 w-6" aria-hidden="true" />
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
              {avatarUrl ? (
                <button
                  type="button"
                  onClick={() => setAvatarUrl(undefined)}
                  className="text-xs font-medium text-destructive hover:underline"
                >
                  Xóa ảnh
                </button>
              ) : (
                <span className="text-[11px] text-muted-foreground">Ảnh nhóm</span>
              )}
            </div>

            <div className="flex-1 space-y-3">
              <div className="space-y-1">
                <label htmlFor="group-name" className="text-xs font-semibold text-foreground">
                  Tên nhóm <span className="text-destructive">*</span>
                </label>
                <Input
                  id="group-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Ví dụ: Đồ án Lập trình mạng - Nhóm 1"
                  maxLength={80}
                  autoFocus
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="group-desc" className="text-xs font-semibold text-foreground">
                  Mô tả nhóm
                </label>
                <Input
                  id="group-desc"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Mục đích trao đổi, lớp học phần hoặc dự án..."
                  maxLength={200}
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                Chọn thành viên ({selectedUsers.length} đã chọn)
              </span>
              <span className="text-xs text-muted-foreground">Tối thiểu 2 người</span>
            </div>

            {selectedUsers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-muted/60 p-2">
                {selectedUsers.map((user) => (
                  <Badge
                    key={user.id}
                    variant="outline"
                    className="gap-1.5 bg-card py-1 pl-2.5 pr-1.5 text-xs font-medium text-foreground"
                  >
                    <span>{user.name}</span>
                    <button
                      type="button"
                      aria-label={`Bỏ chọn ${user.name}`}
                      onClick={() => toggleMember(user.id)}
                      className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm thành viên theo tên, MSSV hoặc email..."
                aria-label="Tìm thành viên để thêm vào nhóm"
                className="pl-10"
              />
            </div>

            <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-border p-1.5">
              {filteredUsers.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Không tìm thấy người dùng phù hợp.
                </p>
              ) : (
                filteredUsers.map((user) => {
                  const checked = selectedIds.includes(user.id);
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => toggleMember(user.id)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-uth-mint-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:bg-uth-deeper/50',
                        checked && 'bg-uth-mint-soft dark:bg-uth-deeper/70',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors',
                          checked
                            ? 'border-uth-deep bg-uth-deep text-white'
                            : 'border-input bg-background',
                        )}
                      >
                        {checked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      </span>

                      <AvatarBadge kind={user.avatarKind} initials={user.initials} size="tiny" />

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {user.department} · {user.studentCode}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Tạo nhóm
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
