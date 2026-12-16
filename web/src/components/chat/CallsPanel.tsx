import { useMemo, useState } from 'react';
import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Users, Video } from 'lucide-react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { Badge } from '@/components/ui/badge';
import type { ConversationItem } from '@/data/mockChat';
import { cn } from '@/lib/utils';
import type { CallMode } from './CallModal';

export interface CallHistoryItem {
  id: string;
  conversationId: string;
  name: string;
  isGroup: boolean;
  mode: CallMode;
  direction: 'outgoing' | 'incoming' | 'missed';
  duration: string;
  time: string;
}

export interface CallsPanelProps {
  conversations: ConversationItem[];
  history: CallHistoryItem[];
  onStartCall: (conversationId: string, mode: CallMode) => void;
}

type CallFilter = 'all' | 'group' | 'missed';

export function CallsPanel({ conversations, history, onStartCall }: CallsPanelProps) {
  const [filter, setFilter] = useState<CallFilter>('all');

  const convMap = useMemo(
    () => new Map(conversations.map((c) => [c.id, c])),
    [conversations],
  );

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (filter === 'group' && !item.isGroup) return false;
      if (filter === 'missed' && item.direction !== 'missed') return false;
      return true;
    });
  }, [history, filter]);

  const groupConversations = useMemo(
    () => conversations.filter((c) => c.isGroup),
    [conversations],
  );

  return (
    <section
      aria-label="Quản lý cuộc gọi"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background text-foreground"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-6 py-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Cuộc gọi</h1>
          <p className="text-xs text-muted-foreground">
            Gọi thoại, gọi video nhóm và xem lịch sử cuộc gọi nội bộ UTH CHAT (Giao diện Demo)
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-full bg-muted p-1">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'group', label: 'Gọi nhóm' },
              { id: 'missed', label: 'Cuộc gọi nhỡ' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                filter === item.id
                  ? 'bg-uth-deep text-white dark:bg-uth-mint dark:text-uth-deeper'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12">
        {/* Lịch sử cuộc gọi */}
        <div className="space-y-3 lg:col-span-7">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Lịch sử cuộc gọi ({filteredHistory.length})
          </h2>

          {filteredHistory.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/60 py-12 text-center text-sm text-muted-foreground">
              Chưa có cuộc gọi nào trong mục này.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredHistory.map((item) => {
                const conv = convMap.get(item.conversationId);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-sm transition-colors hover:border-uth-line"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarBadge
                        kind={conv?.avatarKind ?? (item.isGroup ? 'users' : 'person-teal')}
                        initials={conv?.initials}
                        avatarUrl={conv?.avatarUrl}
                        size="small"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {item.name}
                          </p>
                          {item.isGroup && (
                            <Badge variant="outline" className="px-2 py-0 text-[10px]">
                              Nhóm
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          {item.direction === 'missed' ? (
                            <PhoneMissed className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                          ) : item.direction === 'incoming' ? (
                            <PhoneIncoming className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <PhoneOutgoing className="h-3.5 w-3.5 text-uth-deep dark:text-uth-mint" aria-hidden="true" />
                          )}
                          <span>
                            {item.mode === 'video' ? 'Cuộc gọi video' : 'Cuộc gọi thoại'} ·{' '}
                            {item.duration} · {item.time}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onStartCall(item.conversationId, 'audio')}
                        title="Gọi thoại"
                        aria-label={`Gọi thoại ${item.name}`}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-uth-mint-soft text-uth-deep transition-colors hover:bg-uth-mint dark:bg-uth-deeper dark:text-uth-mint"
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartCall(item.conversationId, 'video')}
                        title="Gọi video"
                        aria-label={`Gọi video ${item.name}`}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-uth-deep text-white transition-colors hover:bg-uth-deeper"
                      >
                        <Video className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Gọi nhanh với các nhóm */}
        <div className="space-y-3 lg:col-span-5">
          <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-muted-foreground">
            <Users className="h-4 w-4" aria-hidden="true" />
            Bắt đầu gọi nhóm nhanh
          </h2>

          <div className="space-y-2">
            {groupConversations.map((group) => (
              <div
                key={group.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarBadge
                    kind={group.avatarKind}
                    initials={group.initials}
                    avatarUrl={group.avatarUrl}
                    size="small"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{group.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {group.memberCount ?? 0} thành viên
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onStartCall(group.id, 'audio')}
                    title={`Gọi thoại nhóm ${group.name}`}
                    aria-label={`Gọi thoại nhóm ${group.name}`}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border text-foreground hover:border-uth-line hover:text-uth-deep"
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(group.id, 'video')}
                    title={`Gọi video nhóm ${group.name}`}
                    aria-label={`Gọi video nhóm ${group.name}`}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-uth-deep text-white hover:bg-uth-deeper"
                  >
                    <Video className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
