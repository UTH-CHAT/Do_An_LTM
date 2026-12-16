import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, SmilePlus } from 'lucide-react';
import {
  CURRENT_USER_ID,
  EXTENDED_REACTION_EMOJIS,
  POPULAR_REACTION_EMOJIS,
  type MessageReaction,
} from '@/data/mockChat';
import { cn } from '@/lib/utils';

export interface MessageReactionToolbarProps {
  reactions: MessageReaction[];
  align: 'left' | 'right';
  onToggleReaction: (emoji: string) => void;
}

export function MessageReactionToolbar({
  reactions,
  align,
  onToggleReaction,
}: MessageReactionToolbarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const myEmojis = useMemo(
    () =>
      new Set(
        reactions
          .filter((item) => item.userId === CURRENT_USER_ID)
          .map((item) => item.emoji),
      ),
    [reactions],
  );

  useEffect(() => {
    if (!pickerOpen) return;

    function handleOutside(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setPickerOpen(false);
        setExpanded(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPickerOpen(false);
        setExpanded(false);
      }
    }

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [pickerOpen]);

  function handlePick(emoji: string) {
    onToggleReaction(emoji);
    setPickerOpen(false);
    setExpanded(false);
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative flex shrink-0 items-center transition-opacity duration-150 motion-reduce:transition-none',
        pickerOpen
          ? 'z-30 opacity-100'
          : 'opacity-0 group-hover/msg:opacity-100 group-focus-within/msg:opacity-100',
      )}
    >
      <button
        type="button"
        aria-label="Thả biểu cảm"
        aria-expanded={pickerOpen}
        title="Thả biểu cảm"
        onClick={() => {
          setPickerOpen((prev) => !prev);
          if (pickerOpen) setExpanded(false);
        }}
        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border/80 bg-card/95 text-muted-foreground shadow-sm transition-colors hover:border-uth-line hover:text-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:text-uth-mint"
      >
        <SmilePlus className="h-4 w-4" aria-hidden="true" />
      </button>

      {pickerOpen && (
        <div
          role="dialog"
          aria-label="Chọn biểu cảm"
          className={cn(
            'absolute bottom-full mb-2 w-max max-w-[272px] rounded-2xl border border-border bg-card p-1.5 shadow-xl animate-scale-in motion-reduce:animate-none',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          <div className="flex items-center gap-0.5">
            {POPULAR_REACTION_EMOJIS.map((emoji) => {
              const active = myEmojis.has(emoji);
              return (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`Thả biểu cảm ${emoji}`}
                  aria-pressed={active}
                  onClick={() => handlePick(emoji)}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full text-lg transition-transform duration-150 hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line motion-reduce:transition-none motion-reduce:hover:scale-100',
                    active && 'bg-uth-mint-soft ring-1 ring-uth-line dark:bg-uth-deeper',
                  )}
                >
                  {emoji}
                </button>
              );
            })}
            <button
              type="button"
              aria-label={expanded ? 'Thu gọn danh sách biểu cảm' : 'Mở rộng danh sách biểu cảm'}
              aria-expanded={expanded}
              onClick={() => setExpanded((prev) => !prev)}
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
                expanded && 'bg-muted text-foreground',
              )}
            >
              <Plus
                className={cn('h-4 w-4 transition-transform duration-150', expanded && 'rotate-45')}
                aria-hidden="true"
              />
            </button>
          </div>

          {expanded && (
            <div className="mt-1.5 grid grid-cols-5 gap-1 border-t border-border pt-1.5">
              {EXTENDED_REACTION_EMOJIS.map((emoji) => {
                const active = myEmojis.has(emoji);
                return (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`Thả biểu cảm ${emoji}`}
                    aria-pressed={active}
                    onClick={() => handlePick(emoji)}
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-full text-lg transition-transform duration-150 hover:scale-120 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line motion-reduce:transition-none',
                      active && 'bg-uth-mint-soft ring-1 ring-uth-line dark:bg-uth-deeper',
                    )}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface MessageReactionBarProps {
  reactions: MessageReaction[];
  align: 'left' | 'right';
  onToggleQuickLike: () => void;
  onOpenDetails: (emoji?: string) => void;
}

export function MessageReactionBar({
  reactions,
  align,
  onToggleQuickLike,
  onOpenDetails,
}: MessageReactionBarProps) {
  const grouped = useMemo(() => {
    const map = new Map<string, MessageReaction[]>();
    for (const item of reactions) {
      const list = map.get(item.emoji);
      if (list) list.push(item);
      else map.set(item.emoji, [item]);
    }
    return Array.from(map.entries()).map(([emoji, items]) => ({
      emoji,
      items,
      hasMine: items.some((i) => i.userId === CURRENT_USER_ID),
      names: items.map((i) => (i.userId === CURRENT_USER_ID ? 'Bạn' : i.userName)),
    }));
  }, [reactions]);

  const hasQuickLiked = useMemo(
    () => reactions.some((item) => item.userId === CURRENT_USER_ID && item.emoji === '👍'),
    [reactions],
  );

  if (grouped.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        'relative z-10 -mt-1.5 flex flex-wrap items-center gap-1',
        align === 'right' ? 'mr-1 justify-end' : 'ml-1 justify-start',
      )}
    >
      {grouped.map((group) => (
        <div key={group.emoji} className="group/pill relative inline-flex">
          <button
            type="button"
            onClick={() => onOpenDetails('all')}
            aria-label={`Biểu cảm ${group.emoji}: ${group.items.length} người (${group.names.join(', ')}). Nhấn để xem chi tiết.`}
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold shadow-sm transition-transform duration-150 hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line motion-reduce:transition-none',
              group.hasMine
                ? 'border-uth-line bg-uth-mint-soft text-uth-deep dark:border-uth-line/60 dark:bg-uth-deeper dark:text-uth-mint'
                : 'border-border bg-card text-foreground hover:border-uth-line/60',
            )}
          >
            <span aria-hidden="true" className="text-sm leading-none">
              {group.emoji}
            </span>
            <span className="tabular-nums">{group.items.length}</span>
          </button>

          {/* Tooltip nền xanh đậm, chữ trắng, bo góc nhẹ, không che bong bóng tin nhắn */}
          <div
            role="tooltip"
            className={cn(
              'pointer-events-none absolute top-full z-30 mt-1.5 w-max max-w-[220px] rounded-lg bg-uth-deep px-2.5 py-1.5 text-xs font-medium leading-snug text-white opacity-0 shadow-lg transition-[opacity,transform] duration-150 translate-y-1 group-hover/pill:translate-y-0 group-hover/pill:opacity-100 group-focus-within/pill:translate-y-0 group-focus-within/pill:opacity-100 motion-reduce:transition-none',
              align === 'right' ? 'right-0' : 'left-0',
            )}
          >
            {group.names.join(', ')}
          </div>
        </div>
      ))}

      {/* Nút thả cảm xúc nhanh 👍 */}
      <button
        type="button"
        onClick={onToggleQuickLike}
        aria-label={hasQuickLiked ? 'Gỡ biểu cảm thích' : 'Thả nhanh biểu cảm thích'}
        aria-pressed={hasQuickLiked}
        title={hasQuickLiked ? 'Gỡ 👍' : 'Thả nhanh 👍'}
        className={cn(
          'inline-flex h-6 w-6 items-center justify-center rounded-full border text-xs transition-all duration-150 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line motion-reduce:transition-none',
          grouped.length > 0
            ? 'opacity-80 hover:opacity-100'
            : 'opacity-0 group-hover/msg:opacity-85 group-focus-within/msg:opacity-100 hover:opacity-100',
          hasQuickLiked
            ? 'border-uth-line bg-uth-mint-soft dark:bg-uth-deeper'
            : 'border-border/80 bg-card/90 hover:border-uth-line',
        )}
      >
        <span aria-hidden="true">👍</span>
      </button>
    </div>
  );
}
