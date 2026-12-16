import { useState, type FormEvent } from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { GroupDialogContent } from '@/components/chat/GroupDialogContent';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { directoryUsers, type ConversationItem, type MemberItem } from '@/data/mockChat';

interface GroupInviteDialogProps {
  conversation?: ConversationItem;
  members: MemberItem[];
  onClose: () => void;
  onJoin: (userId: string) => boolean;
}

export function GroupInviteDialog({ conversation, members, onClose, onJoin }: GroupInviteDialogProps) {
  const [userId, setUserId] = useState('');
  const [error, setError] = useState(false);
  const memberIds = new Set(members.map((member) => member.userId));
  const availableUsers = directoryUsers.filter((user) => !memberIds.has(user.id));
  const canJoin = availableUsers.some((user) => user.id === userId);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canJoin && !onJoin(userId)) setError(true);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <GroupDialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Lời mời tham gia nhóm</DialogTitle>
          <DialogDescription>
            {conversation
              ? 'Chọn người nhận trong danh bạ để mô phỏng việc tham gia qua link mời.'
              : 'Link mời này không có trong dữ liệu mô phỏng của trình duyệt.'}
          </DialogDescription>
        </DialogHeader>
        {conversation ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-uth-mint-soft p-3 dark:bg-uth-deeper">
              <AvatarBadge kind={conversation.avatarKind} avatarUrl={conversation.avatarUrl} size="small" />
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold">{conversation.name}</p>
                <p className="text-xs text-muted-foreground">{members.length} thành viên</p>
              </div>
            </div>
            {availableUsers.length ? (
              <div className="space-y-1.5">
                <label htmlFor="invite-recipient" className="text-sm font-medium">Người nhận mô phỏng</label>
                <select
                  id="invite-recipient"
                  value={canJoin ? userId : ''}
                  onChange={(event) => {
                    setUserId(event.target.value);
                    setError(false);
                  }}
                  className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm focus-visible:ring-2 focus-visible:ring-uth-line"
                >
                  <option value="">Chọn người nhận</option>
                  {availableUsers.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
                </select>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Tất cả người dùng trong danh bạ đã có mặt trong nhóm.</p>
            )}
            {error && <p role="alert" className="text-sm text-destructive">Không thể tham gia nhóm. Vui lòng thử lại.</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>Đóng</Button>
              <Button type="submit" disabled={!canJoin}>Tham gia nhóm</Button>
            </DialogFooter>
          </form>
        ) : (
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Đóng</Button>
          </DialogFooter>
        )}
      </GroupDialogContent>
    </Dialog>
  );
}
