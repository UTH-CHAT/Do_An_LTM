import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Crown,
  Ellipsis,
  Info,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { GroupDialogContent } from '@/components/chat/GroupDialogContent';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  directoryUsers,
  type ConversationItem,
  type MemberItem,
} from '@/data/mockChat';
import { matchesMemberSearch, MAX_GROUP_MEMBERS } from '@/data/groupMembership';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/utils';
import {
  getInitialsFromName,
  pickAvatarKind,
  searchUsers,
} from '@/services/conversations';

export type GroupManageTab = 'add' | 'members' | 'edit';

export interface GroupInfoUpdate {
  name: string;
  description: string;
  avatarUrl?: string;
}

export interface AddMemberModalProps {
  initialTab?: GroupManageTab;
  conversation: ConversationItem;
  members: MemberItem[];
  canManageGroup: boolean;
  canAddMembers?: boolean;
  useApiUsers?: boolean;
  onClose: () => void;
  onAddMembers: (userIds: string[]) => boolean;
  onRemoveMember: (memberId: string) => boolean;
  onUpdateGroup: (update: GroupInfoUpdate) => boolean;
}

const titles: Record<GroupManageTab, string> = {
  members: 'Thành viên',
  add: 'Thêm thành viên',
  edit: 'Chỉnh sửa thông tin nhóm',
};

interface MemberMenuProps {
  member: MemberItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onView: (trigger: HTMLButtonElement | null) => void;
  onRemove?: (trigger: HTMLButtonElement | null) => void;
}

function MemberMenu({ member, open, onOpenChange, onView, onRemove }: MemberMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [opensUpward, setOpensUpward] = useState(false);
  const menuId = `group-member-menu-${member.id}`;

  function openMenu() {
    const trigger = triggerRef.current;
    const list = trigger?.closest('ul');
    if (trigger && list && list.scrollHeight > list.clientHeight) {
      const row = trigger.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      setOpensUpward(bounds.bottom - row.bottom < Math.min(row.top - bounds.top, 88));
    } else {
      setOpensUpward(false);
    }
    onOpenChange(true);
  }

  return (
    <div
      className={cn('relative shrink-0', open && 'z-10')}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onOpenChange(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          onOpenChange(false);
          triggerRef.current?.focus();
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (!open) {
            openMenu();
            return;
          }
          const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
          const index = items.findIndex((item) => item === document.activeElement);
          const offset = event.key === 'ArrowDown' ? 1 : -1;
          items[(index + offset + items.length) % items.length]?.focus();
        }
      }}
    >
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        size="icon"
        className="text-uth-deep dark:text-uth-mint"
        aria-label={`Thao tác với ${member.name}`}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        onClick={() => open ? onOpenChange(false) : openMenu()}
      >
        <Ellipsis className="h-5 w-5" aria-hidden="true" />
      </Button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={`Thao tác với ${member.name}`}
          className={cn(
            'absolute right-0 w-max rounded-xl border border-border bg-popover p-1 shadow-md',
            opensUpward ? 'bottom-full' : 'top-full',
          )}
        >
          <Button
            autoFocus
            type="button"
            role="menuitem"
            tabIndex={-1}
            variant="ghost"
            className="flex h-9 w-full justify-start gap-2 rounded-lg px-3 text-sm"
            onClick={() => onView(triggerRef.current)}
          >
            <Info className="h-4 w-4" aria-hidden="true" /> Xem thông tin
          </Button>
          {onRemove && (
            <Button
              type="button"
              role="menuitem"
              tabIndex={-1}
              variant="ghost"
              className="flex h-9 w-full justify-start gap-2 rounded-lg px-3 text-sm text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => onRemove(triggerRef.current)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Xóa khỏi nhóm
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function AddMemberModal({
  initialTab = 'members',
  conversation,
  members,
  canManageGroup,
  canAddMembers = canManageGroup,
  useApiUsers = false,
  onClose,
  onAddMembers,
  onRemoveMember,
  onUpdateGroup,
}: AddMemberModalProps) {
  const [tab, setTab] = useState(initialTab);
  const activeTab = canManageGroup || (tab === 'add' && canAddMembers) ? tab : 'members';
  const [search, setSearch] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [apiUsers, setApiUsers] = useState<typeof directoryUsers>([]);
  const debouncedSearch = useDebounce(search, 200);
  const [openMemberMenuId, setOpenMemberMenuId] = useState<string | null>(null);
  const [memberToView, setMemberToView] = useState<MemberItem | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<MemberItem | null>(null);
  const [membershipError, setMembershipError] = useState('');

  const [groupName, setGroupName] = useState(conversation.name);
  const [groupDesc, setGroupDesc] = useState(conversation.description ?? '');
  const [groupAvatarUrl, setGroupAvatarUrl] = useState<string | undefined>(
    conversation.avatarUrl,
  );
  const [editError, setEditError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const dialogTriggerRef = useRef<HTMLElement>(null);
  const memberTriggerRef = useRef<HTMLButtonElement>(null);
  const cancelRemoveRef = useRef<HTMLButtonElement>(null);
  const existingUserIds = new Set(members.map((member) => member.userId));
  const reachedMemberLimit = members.length >= MAX_GROUP_MEMBERS;
  const remainingSlots = Math.max(0, MAX_GROUP_MEMBERS - members.length);

  useEffect(() => {
    if (!useApiUsers || activeTab !== 'add') return;
    const trimmed = debouncedSearch.trim();
    if (trimmed.length < 2) {
      setApiUsers([]);
      return;
    }
    const controller = new AbortController();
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
      });
    return () => controller.abort();
  }, [activeTab, debouncedSearch, useApiUsers]);

  const availableUsers = (useApiUsers ? apiUsers : directoryUsers).filter((user) =>
    !existingUserIds.has(user.id)
    && (useApiUsers
      || matchesMemberSearch(search, `${user.name} ${user.studentCode} ${user.email} ${user.department}`)),
  );
  const filteredMembers = members.filter((member) =>
    matchesMemberSearch(search, `${member.name} ${member.email ?? ''} ${member.department ?? ''} ${member.groupRole}`),
  );

  function showTab(nextTab: GroupManageTab) {
    setTab(nextTab);
    setSearch('');
    setSelectedUserIds([]);
    setMembershipError('');
    setOpenMemberMenuId(null);
  }

  function toggleSelectUser(userId: string) {
    if (!selectedUserIds.includes(userId) && selectedUserIds.length >= remainingSlots) {
      setMembershipError(`Nhóm chỉ hỗ trợ tối đa ${MAX_GROUP_MEMBERS} thành viên.`);
      return;
    }
    setMembershipError('');
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }

  function handleConfirmAdd() {
    if (!canAddMembers || selectedUserIds.length === 0) return;
    if (onAddMembers(selectedUserIds)) showTab('members');
    else setMembershipError('Không thể thêm thành viên. Vui lòng thử lại.');
  }

  function handleConfirmRemove() {
    if (!canManageGroup || !memberToRemove) return;
    if (onRemoveMember(memberToRemove.id)) setMemberToRemove(null);
    else setMembershipError('Không thể xóa thành viên. Vui lòng thử lại.');
  }

  function closeRemoveDialog() {
    setMemberToRemove(null);
    setMembershipError('');
  }

  function restoreMemberFocus(event: Event) {
    event.preventDefault();
    const trigger = memberTriggerRef.current;
    if (trigger?.isConnected) trigger.focus();
    else searchRef.current?.focus();
  }

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setGroupAvatarUrl(reader.result);
        setSavedNotice(false);
      }
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  }

  function handleSaveGroupInfo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManageGroup) return;
    const cleanName = groupName.trim();
    if (cleanName.length < 2) {
      setEditError('Tên nhóm phải có ít nhất 2 ký tự.');
      return;
    }
    const saved = onUpdateGroup({
      name: cleanName,
      description: groupDesc.trim(),
      avatarUrl: groupAvatarUrl,
    });
    setEditError(saved ? null : 'Không thể lưu thông tin nhóm. Vui lòng thử lại.');
    setSavedNotice(saved);
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <GroupDialogContent
        className="max-w-xl"
        onOpenAutoFocus={(event) => {
          if (document.activeElement instanceof HTMLElement) dialogTriggerRef.current = document.activeElement;
          if (searchRef.current) {
            event.preventDefault();
            searchRef.current.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          if (dialogTriggerRef.current?.isConnected) {
            event.preventDefault();
            dialogTriggerRef.current.focus();
          }
        }}
        onEscapeKeyDown={(event) => {
          if (openMemberMenuId) event.preventDefault();
        }}
      >
        <DialogHeader>
          <div className="flex items-center gap-2">
            {activeTab !== 'members' && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Về danh sách thành viên"
                className="-ml-1 h-8 w-8 shrink-0 text-uth-deep dark:text-uth-mint"
                onClick={() => showTab('members')}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
            <DialogTitle>{titles[activeTab]}</DialogTitle>
          </div>
          <DialogDescription>
            {conversation.name}{activeTab === 'members' && ` · ${members.length} thành viên`}
          </DialogDescription>
        </DialogHeader>

        {activeTab !== 'edit' && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-uth-deep dark:text-uth-mint" aria-hidden="true" />
              <Input
                key={activeTab}
                ref={searchRef}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={activeTab === 'members' ? 'Tìm thành viên' : 'Tìm theo tên, MSSV hoặc email'}
                aria-label={activeTab === 'members' ? 'Tìm thành viên' : 'Tìm người dùng để thêm vào nhóm'}
                className="pl-10"
              />
            </div>
            {activeTab === 'members' && canManageGroup && (
              <Button
                type="button"
                size="sm"
                className="h-10 self-end"
                disabled={reachedMemberLimit}
                title={reachedMemberLimit ? `Nhóm đã đạt tối đa ${MAX_GROUP_MEMBERS} thành viên` : undefined}
                onClick={() => showTab('add')}
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" /> Thêm thành viên
              </Button>
            )}
          </div>
        )}

        {activeTab === 'add' && (
          <div className="space-y-3">
            <div className="max-h-[min(40dvh,18rem)] space-y-1 overflow-y-auto rounded-xl border border-border p-1.5">
              {availableUsers.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  {search.trim()
                    ? 'Không tìm thấy người dùng phù hợp.'
                    : 'Tất cả người dùng trong danh bạ đã có mặt trong nhóm.'}
                </p>
              ) : (
                availableUsers.map((user) => {
                  const checked = selectedUserIds.includes(user.id);
                  return (
                    <button
                      key={user.id}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleSelectUser(user.id)}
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

            {membershipError && <p role="alert" className="text-sm text-destructive">{membershipError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Đóng
              </Button>
              <Button
                type="button"
                disabled={selectedUserIds.length === 0}
                onClick={handleConfirmAdd}
              >
                Thêm {selectedUserIds.length > 0 ? `(${selectedUserIds.length})` : ''}
              </Button>
            </DialogFooter>
          </div>
        )}

        {activeTab === 'members' && (
          filteredMembers.length ? (
            <ul
              aria-label="Danh sách thành viên"
              className={cn(
                'divide-y divide-border/70 rounded-xl border border-border bg-background/60',
                filteredMembers.length > 3 && 'max-h-[min(52dvh,25rem)] overflow-y-auto',
              )}
            >
              {filteredMembers.map((member) => {
                const isOwner = member.groupRole === 'OWNER';
                return (
                  <li
                    key={member.id}
                    className="flex items-center gap-2 p-2.5 sm:gap-3 sm:px-3"
                  >
                    <AvatarBadge
                      kind={member.avatarKind}
                      initials={member.initials}
                      size="small"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-words text-sm font-semibold text-foreground">
                          {member.name}
                        </span>
                        <Badge
                          variant={isOwner ? 'default' : 'secondary'}
                          className={cn(
                            'gap-1 px-2 py-0.5 text-[10px] tracking-wide',
                            isOwner
                              ? 'bg-uth-deep text-white dark:bg-uth-mint dark:text-uth-deeper'
                              : 'bg-uth-mint-soft text-uth-deeper dark:bg-uth-deeper dark:text-uth-mint',
                          )}
                        >
                          {isOwner && <Crown className="h-3 w-3" aria-hidden="true" />}
                          {isOwner ? 'OWNER' : 'MEMBER'}
                        </Badge>
                      </div>
                      <p className="mt-0.5 break-words text-xs text-muted-foreground">
                        {member.role}
                        {member.department ? ` · ${member.department}` : ''}
                      </p>
                    </div>

                    <MemberMenu
                      member={member}
                      open={openMemberMenuId === member.id}
                      onOpenChange={(open) => setOpenMemberMenuId((current) =>
                        open ? member.id : current === member.id ? null : current,
                      )}
                      onView={(trigger) => {
                        memberTriggerRef.current = trigger;
                        setOpenMemberMenuId(null);
                        setMemberToView(member);
                      }}
                      onRemove={canManageGroup && !isOwner ? (trigger) => {
                        memberTriggerRef.current = trigger;
                        setOpenMemberMenuId(null);
                        setMembershipError('');
                        setMemberToRemove(member);
                      } : undefined}
                    />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-xl border border-border py-8 text-center text-sm text-muted-foreground">
              {search.trim() ? 'Không tìm thấy thành viên phù hợp.' : 'Nhóm chưa có thành viên.'}
            </p>
          )
        )}

        {activeTab === 'edit' && (
          <form onSubmit={handleSaveGroupInfo} className="space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Đổi ảnh đại diện nhóm"
                  className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-uth-line bg-uth-mint-soft text-uth-deep transition-colors hover:border-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
                >
                  {groupAvatarUrl ? (
                    <img
                      src={groupAvatarUrl}
                      alt="Ảnh đại diện nhóm"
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
                {groupAvatarUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setGroupAvatarUrl(undefined);
                      setSavedNotice(false);
                    }}
                    className="text-xs font-medium text-destructive hover:underline"
                  >
                    Xóa ảnh
                  </button>
                )}
              </div>

              <div className="flex-1 space-y-3">
                <div className="space-y-1">
                  <label htmlFor="edit-group-name" className="text-xs font-semibold text-foreground">
                    Tên nhóm <span className="text-destructive">*</span>
                  </label>
                  <Input
                    id="edit-group-name"
                    value={groupName}
                    onChange={(event) => {
                      setGroupName(event.target.value);
                      setEditError(null);
                      setSavedNotice(false);
                    }}
                    maxLength={80}
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="edit-group-desc" className="text-xs font-semibold text-foreground">
                    Mô tả nhóm
                  </label>
                  <Input
                    id="edit-group-desc"
                    value={groupDesc}
                    onChange={(event) => {
                      setGroupDesc(event.target.value);
                      setSavedNotice(false);
                    }}
                    placeholder="Nhập mô tả cho nhóm..."
                    maxLength={200}
                  />
                </div>
              </div>
            </div>

            {editError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {editError}
              </p>
            )}
            {savedNotice && (
              <p role="status" className="text-xs font-medium text-uth-deep dark:text-uth-line">
                Đã lưu thông tin nhóm thành công.
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Đóng
              </Button>
              <Button type="submit">Lưu thay đổi</Button>
            </DialogFooter>
          </form>
        )}
        <Dialog open={Boolean(memberToView)} onOpenChange={(next) => !next && setMemberToView(null)}>
          <GroupDialogContent
            className="max-w-md"
            onCloseAutoFocus={restoreMemberFocus}
          >
            <DialogHeader>
              <DialogTitle>Thông tin thành viên</DialogTitle>
              <DialogDescription>{conversation.name}</DialogDescription>
            </DialogHeader>
            {memberToView && (
              <div className="flex items-center gap-3 rounded-xl bg-uth-mint-soft p-3 dark:bg-uth-deeper">
                <AvatarBadge kind={memberToView.avatarKind} initials={memberToView.initials} size="small" />
                <div className="min-w-0 space-y-1 break-words">
                  <p className="text-sm font-semibold">{memberToView.name}</p>
                  <p className="text-xs text-muted-foreground">{memberToView.groupRole} · {memberToView.role}</p>
                  {memberToView.department && <p className="text-xs text-muted-foreground">{memberToView.department}</p>}
                </div>
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMemberToView(null)}>Đóng</Button>
            </DialogFooter>
          </GroupDialogContent>
        </Dialog>

        <Dialog open={canManageGroup && Boolean(memberToRemove)} onOpenChange={(next) => !next && closeRemoveDialog()}>
          <GroupDialogContent
            className="max-w-md"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              cancelRemoveRef.current?.focus();
            }}
            onCloseAutoFocus={restoreMemberFocus}
          >
            <DialogHeader>
              <DialogTitle>Xóa thành viên?</DialogTitle>
              <DialogDescription>Bạn sắp xóa người này khỏi nhóm {conversation.name}.</DialogDescription>
            </DialogHeader>
            {memberToRemove && (
              <div className="flex items-center gap-3 rounded-xl bg-uth-mint-soft p-3 dark:bg-uth-deeper">
                <AvatarBadge kind={memberToRemove.avatarKind} initials={memberToRemove.initials} size="small" />
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{memberToRemove.name}</p>
                  <p className="text-xs text-muted-foreground">MEMBER</p>
                </div>
              </div>
            )}
            {membershipError && <p role="alert" className="text-sm text-destructive">{membershipError}</p>}
            <DialogFooter className="flex-row justify-end">
              <Button ref={cancelRemoveRef} type="button" variant="outline" onClick={closeRemoveDialog}>Hủy</Button>
              <Button type="button" variant="destructive" onClick={handleConfirmRemove}>Xóa</Button>
            </DialogFooter>
          </GroupDialogContent>
        </Dialog>
      </GroupDialogContent>
    </Dialog>
  );
}
