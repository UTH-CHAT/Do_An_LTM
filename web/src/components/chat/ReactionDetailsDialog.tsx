import { useMemo, useState } from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { CURRENT_USER_ID, type MessageReaction } from '@/data/mockChat';
import { cn } from '@/lib/utils';

export interface ReactionDetailsDialogProps {
  open: boolean;
  reactions: MessageReaction[];
  initialFilter?: string;
  onClose: () => void;
  onToggleReaction: (emoji: string) => void;
}

export function ReactionDetailsDialog({
  open,
  reactions,
  initialFilter = 'all',
  onClose,
  onToggleReaction,
}: ReactionDetailsDialogProps) {
  const [selectedTab, setSelectedTab] = useState<string>(initialFilter);

  const emojiTabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of reactions) {
      counts.set(item.emoji, (counts.get(item.emoji) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([emoji, count]) => ({ emoji, count }));
  }, [reactions]);

  const effectiveTab =
    selectedTab === 'all' || emojiTabs.some((t) => t.emoji === selectedTab)
      ? selectedTab
      : 'all';

  const visibleReactions = useMemo(() => {
    if (effectiveTab === 'all') return reactions;
    return reactions.filter((item) => item.emoji === effectiveTab);
  }, [reactions, effectiveTab]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-[420px] gap-0 overflow-hidden rounded-2xl p-0">
        <DialogHeader className="px-5 pb-3 pt-5">
          <DialogTitle className="text-lg font-bold">Biểu cảm</DialogTitle>
          <DialogDescription className="sr-only">
            Danh sách người đã thả biểu cảm cho tin nhắn này
          </DialogDescription>
        </DialogHeader>

        <div
          role="tablist"
          aria-label="Lọc theo biểu cảm"
          className="flex items-center gap-1.5 overflow-x-auto border-b border-border px-5 pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'all'}
            onClick={() => setSelectedTab('all')}
            className={cn(
              'shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
              effectiveTab === 'all'
                ? 'bg-uth-mint-soft text-uth-deep dark:bg-uth-deeper dark:text-uth-mint'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            Tất cả ({reactions.length})
          </button>

          {emojiTabs.map((tab) => (
            <button
              key={tab.emoji}
              type="button"
              role="tab"
              aria-selected={effectiveTab === tab.emoji}
              onClick={() => setSelectedTab(tab.emoji)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
                effectiveTab === tab.emoji
                  ? 'bg-uth-mint-soft text-uth-deep dark:bg-uth-deeper dark:text-uth-mint'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <span aria-hidden="true">{tab.emoji}</span>
              <span>({tab.count})</span>
            </button>
          ))}
        </div>

        <div className="max-h-[min(52dvh,22rem)] overflow-y-auto px-5 py-3">
          {visibleReactions.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Chưa có biểu cảm nào cho tin nhắn này.
            </p>
          ) : (
            <ul className="divide-y divide-border/60">
              {visibleReactions.map((item) => {
                const isMine = item.userId === CURRENT_USER_ID;
                return (
                  <li
                    key={`${item.userId}-${item.emoji}`}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarBadge
                        kind={item.userAvatar}
                        initials={item.userInitials}
                        size="small"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {isMine ? 'Bạn' : item.userName}
                        </p>
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => onToggleReaction(item.emoji)}
                            className="text-xs font-medium text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:underline"
                          >
                            Nhấn để gỡ biểu cảm
                          </button>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 text-xl leading-none" aria-hidden="true">
                      {item.emoji}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
