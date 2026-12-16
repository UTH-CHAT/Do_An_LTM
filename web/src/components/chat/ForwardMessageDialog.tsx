import { useMemo, useState } from 'react';
import { Check, Forward, Search } from 'lucide-react';
import { AvatarBadge } from '@/components/AvatarBadge';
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
import { matchesMemberSearch } from '@/data/groupMembership';
import type { ChatMessage, ConversationItem } from '@/data/mockChat';
import { useDebounce } from '@/hooks/useDebounce';

export interface ForwardMessageDialogProps {
  open: boolean;
  message: ChatMessage | null;
  conversations: ConversationItem[];
  onClose: () => void;
  onForward: (targetConversationId: string, message: ChatMessage) => void;
}

export function ForwardMessageDialog({
  open,
  message,
  conversations,
  onClose,
  onForward,
}: ForwardMessageDialogProps) {
  const [query, setQuery] = useState('');
  const [sentIds, setSentIds] = useState<string[]>([]);
  const debouncedQuery = useDebounce(query, 150);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim();
    if (!q) return conversations;
    return conversations.filter((conv) => matchesMemberSearch(q, conv.name));
  }, [conversations, debouncedQuery]);

  function handleOpenChange(next: boolean) {
    if (!next) {
      setQuery('');
      setSentIds([]);
      onClose();
    }
  }

  function handleSend(targetId: string) {
    if (!message || sentIds.includes(targetId)) return;
    onForward(targetId, message);
    setSentIds((prev) => [...prev, targetId]);
  }

  const previewText = message
    ? message.text || (message.attachment ? `[Tệp] ${message.attachment.fileName}` : '')
    : '';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md p-5 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Forward className="h-5 w-5 text-uth-deep dark:text-uth-mint" aria-hidden="true" />
            Chuyển tiếp tin nhắn
          </DialogTitle>
          <DialogDescription className="line-clamp-2">
            {previewText}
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
            placeholder="Tìm cuộc trò chuyện hoặc nhóm..."
            aria-label="Tìm cuộc trò chuyện để chuyển tiếp"
            className="pl-10"
            autoFocus
          />
        </div>

        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Không tìm thấy hội thoại phù hợp.
            </p>
          ) : (
            filtered.map((conv) => {
              const sent = sentIds.includes(conv.id);
              return (
                <div
                  key={conv.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/60 p-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AvatarBadge
                      kind={conv.avatarKind}
                      initials={conv.initials}
                      avatarUrl={conv.avatarUrl}
                      size="small"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{conv.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {conv.isGroup
                          ? `Nhóm · ${conv.memberCount ?? 0} thành viên`
                          : 'Trò chuyện cá nhân'}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={sent ? 'secondary' : 'default'}
                    disabled={sent}
                    onClick={() => handleSend(conv.id)}
                  >
                    {sent ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Đã gửi
                      </>
                    ) : (
                      'Gửi'
                    )}
                  </Button>
                </div>
              );
            })
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
            Xong
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
