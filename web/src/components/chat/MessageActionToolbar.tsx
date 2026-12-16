import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Forward,
  MoreVertical,
  Pin,
  PinOff,
  Plus,
  Reply,
  RotateCcw,
  SmilePlus,
  Trash2,
} from 'lucide-react';
import {
  CURRENT_USER_ID,
  EXTENDED_REACTION_EMOJIS,
  POPULAR_REACTION_EMOJIS,
  type ChatMessage,
  type MessageReaction,
} from '@/data/mockChat';
import { cn } from '@/lib/utils';

export interface MessageActionToolbarProps {
  message: ChatMessage;
  reactions: MessageReaction[];
  align: 'left' | 'right';
  forceVisible?: boolean;
  onToggleReaction: (emoji: string) => void;
  onReply: () => void;
  onForward: () => void;
  onTogglePin: () => void;
  onRequestRecall: () => void;
  onRequestDeleteForMe: () => void;
}

export function MessageActionToolbar({
  message,
  reactions,
  align,
  forceVisible = false,
  onToggleReaction,
  onReply,
  onForward,
  onTogglePin,
  onRequestRecall,
  onRequestDeleteForMe,
}: MessageActionToolbarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const isRecalled = Boolean(message.recalled);
  const isPinned = Boolean(message.pinnedBy);
  const anyOpen = pickerOpen || menuOpen;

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
    if (!anyOpen) return;

    function handleOutside(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setPickerOpen(false);
        setExpanded(false);
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPickerOpen(false);
        setExpanded(false);
        setMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [anyOpen]);

  function closeAll() {
    setPickerOpen(false);
    setExpanded(false);
    setMenuOpen(false);
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative flex shrink-0 items-center gap-1 transition-opacity duration-150 motion-reduce:transition-none',
        anyOpen || forceVisible
          ? 'z-30 opacity-100'
          : 'opacity-0 group-hover/msg:opacity-100 group-focus-within/msg:opacity-100',
      )}
    >
      {!isRecalled && (
        <>
          <button
            type="button"
            aria-label="Thả biểu cảm"
            aria-expanded={pickerOpen}
            title="Thả biểu cảm"
            onClick={(event) => {
              event.stopPropagation();
              setMenuOpen(false);
              setPickerOpen((prev) => !prev);
              if (pickerOpen) setExpanded(false);
            }}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-card/95 text-muted-foreground shadow-sm transition-colors hover:border-uth-line hover:text-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:text-uth-mint"
          >
            <SmilePlus className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label="Trả lời tin nhắn"
            title="Trả lời"
            onClick={(event) => {
              event.stopPropagation();
              closeAll();
              onReply();
            }}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-card/95 text-muted-foreground shadow-sm transition-colors hover:border-uth-line hover:text-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:text-uth-mint"
          >
            <Reply className="h-4 w-4" aria-hidden="true" />
          </button>
        </>
      )}

      <button
        type="button"
        aria-label="Thêm thao tác tin nhắn"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        title="Thêm thao tác"
        onClick={(event) => {
          event.stopPropagation();
          setPickerOpen(false);
          setExpanded(false);
          setMenuOpen((prev) => !prev);
        }}
        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-card/95 text-muted-foreground shadow-sm transition-colors hover:border-uth-line hover:text-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:text-uth-mint"
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </button>

      {/* Emoji Picker Popover */}
      {pickerOpen && !isRecalled && (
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
                  onClick={() => {
                    onToggleReaction(emoji);
                    closeAll();
                  }}
                  className={cn(
                    'flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-lg transition-transform duration-150 hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line motion-reduce:transition-none motion-reduce:hover:scale-100',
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
                'flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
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
                    onClick={() => {
                      onToggleReaction(emoji);
                      closeAll();
                    }}
                    className={cn(
                      'flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-lg transition-transform duration-150 hover:scale-110 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line motion-reduce:transition-none',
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

      {/* More Actions Floating Menu */}
      {menuOpen && (
        <div
          role="menu"
          aria-label="Menu thao tác tin nhắn"
          className={cn(
            'absolute bottom-full mb-2 w-52 rounded-2xl border border-border bg-card p-1.5 text-card-foreground shadow-xl animate-scale-in motion-reduce:animate-none',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {!isRecalled && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeAll();
                  onReply();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-uth-mint-soft/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:bg-uth-deeper/70"
              >
                <Reply className="h-4 w-4 text-uth-deep dark:text-uth-mint" aria-hidden="true" />
                Trả lời
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeAll();
                  onForward();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-uth-mint-soft/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:bg-uth-deeper/70"
              >
                <Forward className="h-4 w-4 text-uth-deep dark:text-uth-mint" aria-hidden="true" />
                Chuyển tiếp
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeAll();
                  onTogglePin();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-uth-mint-soft/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:bg-uth-deeper/70"
              >
                {isPinned ? (
                  <>
                    <PinOff className="h-4 w-4 text-uth-deep dark:text-uth-mint" aria-hidden="true" />
                    Bỏ ghim tin nhắn
                  </>
                ) : (
                  <>
                    <Pin className="h-4 w-4 text-uth-deep dark:text-uth-mint" aria-hidden="true" />
                    Ghim tin nhắn
                  </>
                )}
              </button>

              <div className="my-1 border-t border-border" />
            </>
          )}

          {message.mine && !isRecalled && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeAll();
                onRequestRecall();
              }}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Thu hồi với mọi người
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeAll();
              onRequestDeleteForMe();
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Xóa với chính mình
          </button>
        </div>
      )}
    </div>
  );
}
