import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, Clock, MessageSquarePlus, Pin, PinOff, Search, Users, X } from 'lucide-react';
import { matchesMemberSearch } from '@/data/groupMembership';
import {
  directoryUsers,
  type AvatarKind,
  type ConversationItem,
  type DirectoryUser,
} from '@/data/mockChat';
import { isRealtimeRoom } from '@/services/conversations';
import { cn } from '@/lib/utils';
import { AvatarBadge } from './AvatarBadge';
import { Icon } from './Icons';

export type FilterMode = 'all' | 'group' | 'direct';

const RECENT_SEARCH_KEY = 'uth-chat-recent-searches-v1';
const MAX_RECENT_ITEMS = 8;

interface RecentSearchEntry {
  key: string;
  kind: 'conversation' | 'user';
  targetId: string;
  name: string;
  subtitle: string;
  avatarKind: AvatarKind;
  initials?: string;
  avatarUrl?: string;
}

function loadRecentSearches(): RecentSearchEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as RecentSearchEntry[]) : [];
  } catch {
    return [];
  }
}

interface ConversationListProps {
  conversations: ConversationItem[];
  allConversations: ConversationItem[];
  draftsByConv: Record<string, string>;
  pinnedConvIds: Set<string>;
  selectedId: string;
  search: string;
  filter: FilterMode;
  onSelect: (id: string) => void;
  onTogglePinConversation: (id: string) => void;
  onStartDirectChat: (user: DirectoryUser) => void;
  onSearchChange: (value: string) => void;
  onFilterChange: (mode: FilterMode) => void;
  onOpenNewChat: () => void;
  onOpenCreateGroup: () => void;
}

const filters: { id: FilterMode; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'group', label: 'Nhóm' },
  { id: 'direct', label: 'Cá nhân' },
];

export function ConversationList({
  conversations,
  allConversations,
  draftsByConv,
  pinnedConvIds,
  selectedId,
  search,
  filter,
  onSelect,
  onTogglePinConversation,
  onStartDirectChat,
  onSearchChange,
  onFilterChange,
  onOpenNewChat,
  onOpenCreateGroup,
}: ConversationListProps) {
  const [searchActive, setSearchActive] = useState(false);
  const [recentSearches, setRecentSearches] = useState<RecentSearchEntry[]>(loadRecentSearches);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(recentSearches));
    } catch {
      // Ignore storage quota errors
    }
  }, [recentSearches]);

  const filterTrackRef = useRef<HTMLDivElement | null>(null);
  const filterBtnRefs = useRef<Record<FilterMode, HTMLButtonElement | null>>({
    all: null,
    group: null,
    direct: null,
  });
  const stretchTimerRef = useRef<number | null>(null);
  const [pillMetrics, setPillMetrics] = useState<{ x: number; width: number; ready: boolean }>({
    x: 4,
    width: 0,
    ready: false,
  });
  const [pillStretching, setPillStretching] = useState(false);

  const measureActivePill = useCallback(() => {
    const activeEl = filterBtnRefs.current[filter];
    if (!activeEl) return;
    setPillMetrics({
      x: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, [filter]);

  useLayoutEffect(() => {
    if (searchActive) return;
    measureActivePill();
  }, [measureActivePill, searchActive]);

  useEffect(() => {
    if (searchActive) return;
    const track = filterTrackRef.current;
    if (!track) return;

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measureActivePill()) : null;
    ro?.observe(track);
    window.addEventListener('resize', measureActivePill);
    document.fonts?.ready.then(measureActivePill).catch(() => {});

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureActivePill);
    };
  }, [measureActivePill, searchActive]);

  useEffect(() => {
    return () => {
      if (stretchTimerRef.current !== null) {
        window.clearTimeout(stretchTimerRef.current);
      }
    };
  }, []);

  function triggerLiquidStretch() {
    setPillStretching(true);
    if (stretchTimerRef.current !== null) {
      window.clearTimeout(stretchTimerRef.current);
    }
    stretchTimerRef.current = window.setTimeout(() => {
      setPillStretching(false);
      stretchTimerRef.current = null;
    }, 260);
  }

  function pushRecent(entry: RecentSearchEntry) {
    setRecentSearches((prev) => [
      entry,
      ...prev.filter((item) => item.key !== entry.key),
    ].slice(0, MAX_RECENT_ITEMS));
  }

  function removeRecent(key: string) {
    setRecentSearches((prev) => prev.filter((item) => item.key !== key));
  }

  function exitSearchMode() {
    onSearchChange('');
    setSearchActive(false);
    searchInputRef.current?.blur();
  }

  function handleClearSearch() {
    onSearchChange('');
    searchInputRef.current?.focus();
  }

  function handlePickConversation(item: ConversationItem) {
    // Tìm kiếm gần đây nằm trong localStorage dùng chung, nên không ghi phòng thật vào đó.
    if (!isRealtimeRoom(item.id)) {
      pushRecent({
        key: `conv:${item.id}`,
        kind: 'conversation',
        targetId: item.id,
        name: item.name,
        subtitle: item.isGroup ? `Nhóm · ${item.memberCount ?? 0} thành viên` : 'Trò chuyện cá nhân',
        avatarKind: item.avatarKind,
        initials: item.initials,
        avatarUrl: item.avatarUrl,
      });
    }
    onSelect(item.id);
    exitSearchMode();
  }

  function handlePickDirectoryUser(user: DirectoryUser) {
    pushRecent({
      key: `user:${user.id}`,
      kind: 'user',
      targetId: user.id,
      name: user.name,
      subtitle: `${user.department} · ${user.studentCode}`,
      avatarKind: user.avatarKind,
      initials: user.initials,
    });
    onStartDirectChat(user);
    exitSearchMode();
  }

  function handlePickRecent(entry: RecentSearchEntry) {
    if (entry.kind === 'conversation') {
      const existing = allConversations.find((c) => c.id === entry.targetId);
      if (existing) {
        handlePickConversation(existing);
        return;
      }
    }
    const user = directoryUsers.find((u) => u.id === entry.targetId);
    if (user) {
      handlePickDirectoryUser(user);
      return;
    }
    removeRecent(entry.key);
  }

  const trimmedQuery = search.trim();

  const matchedConversations = useMemo(() => {
    if (!trimmedQuery) return [];
    return allConversations.filter((conv) =>
      matchesMemberSearch(trimmedQuery, `${conv.name} ${conv.preview}`),
    );
  }, [allConversations, trimmedQuery]);

  const matchedUsers = useMemo(() => {
    if (!trimmedQuery) return [];
    const matchedDirectIds = new Set(
      matchedConversations
        .filter((c) => !c.isGroup && c.directUserId)
        .map((c) => c.directUserId as string),
    );
    return directoryUsers.filter(
      (user) =>
        !matchedDirectIds.has(user.id) &&
        matchesMemberSearch(
          trimmedQuery,
          `${user.name} ${user.studentCode} ${user.email} ${user.department}`,
        ),
    );
  }, [matchedConversations, trimmedQuery]);

  return (
    <aside className="list" aria-label="Danh sách trò chuyện">
      <div className="listhead">
        {!searchActive && (
          <div className="heading">
            <h1>Trò chuyện</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <button
                type="button"
                className="icon"
                title="Cuộc trò chuyện mới (1-1)"
                aria-label="Cuộc trò chuyện mới"
                onClick={onOpenNewChat}
              >
                <MessageSquarePlus size={19} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon"
                title="Tạo nhóm Chat mới"
                aria-label="Tạo nhóm Chat mới"
                onClick={onOpenCreateGroup}
              >
                <Users size={19} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          {searchActive && (
            <button
              type="button"
              onClick={exitSearchMode}
              aria-label="Quay về danh sách trò chuyện"
              title="Quay về màn hình chat"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <div
            className={cn(
              'search flex-1 !mb-0',
              searchActive && 'ring-2 ring-uth-line/60',
            )}
          >
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              ref={searchInputRef}
              value={search}
              onFocus={() => setSearchActive(true)}
              onChange={(event) => {
                if (!searchActive) setSearchActive(true);
                onSearchChange(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  exitSearchMode();
                }
              }}
              placeholder="Tìm kiếm trò chuyện, nhóm, MSSV..."
              aria-label="Tìm kiếm trò chuyện và người dùng"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Xóa từ khóa tìm kiếm"
                title="Xóa tìm kiếm"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted-foreground/25 text-foreground transition-colors hover:bg-muted-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {!searchActive && (
          <div
            ref={filterTrackRef}
            className="filters mt-3"
            role="tablist"
            aria-label="Lọc hội thoại"
            onPointerMove={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              event.currentTarget.style.setProperty('--track-x', `${event.clientX - rect.left}px`);
              event.currentTarget.style.setProperty('--track-y', `${event.clientY - rect.top}px`);
            }}
            onPointerDown={() => setPillStretching(true)}
            onPointerUp={() => setPillStretching(false)}
            onPointerLeave={() => setPillStretching(false)}
          >
            <span
              aria-hidden="true"
              className={cn(
                'filter-glass-pill',
                pillMetrics.ready && 'is-ready',
                pillStretching && 'is-stretching',
              )}
              style={
                {
                  '--pill-x': `${pillMetrics.x}px`,
                  '--pill-w': `${pillMetrics.width}px`,
                } as CSSProperties
              }
            >
              <span className="filter-glass-pill-inner" />
            </span>

            {filters.map((item) => (
              <button
                key={item.id}
                ref={(node) => {
                  filterBtnRefs.current[item.id] = node;
                }}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                className={`filter${filter === item.id ? ' active' : ''}`}
                onClick={() => {
                  if (filter !== item.id) {
                    triggerLiquidStretch();
                    onFilterChange(item.id);
                  }
                }}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {searchActive ? (
        <div className="flex-1 overflow-y-auto px-2 pb-4 pt-2">
          {!trimmedQuery ? (
            <>
              <div className="mb-3">
                <div className="flex items-center justify-between px-2 py-1.5">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Tìm kiếm mới đây
                  </span>
                  {recentSearches.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRecentSearches([])}
                      className="text-xs font-medium text-uth-deep hover:underline dark:text-uth-mint"
                    >
                      Xóa tất cả
                    </button>
                  )}
                </div>

                {recentSearches.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-muted-foreground">
                    Chưa có tìm kiếm gần đây. Hãy nhập tên, nhóm hoặc chọn nhanh bên dưới.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {recentSearches.map((entry) => (
                      <div
                        key={entry.key}
                        className="group flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-uth-mint-soft/70 dark:hover:bg-uth-deeper/50"
                      >
                        <button
                          type="button"
                          onClick={() => handlePickRecent(entry)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line rounded-lg"
                        >
                          <AvatarBadge
                            kind={entry.avatarKind}
                            initials={entry.initials}
                            avatarUrl={entry.avatarUrl}
                            size="small"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {entry.name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {entry.subtitle}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRecent(entry.key)}
                          aria-label={`Xóa ${entry.name} khỏi tìm kiếm gần đây`}
                          title="Xóa khỏi lịch sử"
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Tất cả hội thoại & nhóm ({allConversations.length})
                </div>
                <div className="space-y-1">
                  {allConversations.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handlePickConversation(item)}
                      className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-uth-mint-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:bg-uth-deeper/50"
                    >
                      <AvatarBadge
                        kind={item.avatarKind}
                        initials={item.initials}
                        avatarUrl={item.avatarUrl}
                        size="small"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {item.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {item.isGroup
                            ? `Nhóm · ${item.memberCount ?? 0} thành viên`
                            : item.preview}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : matchedConversations.length === 0 && matchedUsers.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              Không tìm thấy tài khoản hoặc nhóm phù hợp với &ldquo;{trimmedQuery}&rdquo;.
            </div>
          ) : (
            <div className="space-y-4">
              {matchedConversations.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Hội thoại & Nhóm ({matchedConversations.length})
                  </div>
                  <div className="space-y-1">
                    {matchedConversations.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handlePickConversation(item)}
                        className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-uth-mint-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:bg-uth-deeper/50"
                      >
                        <AvatarBadge
                          kind={item.avatarKind}
                          initials={item.initials}
                          avatarUrl={item.avatarUrl}
                          size="small"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {item.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.preview}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedUsers.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Danh bạ UTH ({matchedUsers.length})
                  </div>
                  <div className="space-y-1">
                    {matchedUsers.map((user) => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => handlePickDirectoryUser(user)}
                        className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-uth-mint-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:bg-uth-deeper/50"
                      >
                        <AvatarBadge
                          kind={user.avatarKind}
                          initials={user.initials}
                          size="small"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {user.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {user.department} · {user.studentCode}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : conversations.length === 0 ? (
        <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
          Không tìm thấy cuộc trò chuyện phù hợp.
        </div>
      ) : (
        conversations.map((item) => {
          const draftText = draftsByConv[item.id]?.trim();
          const isPinned = pinnedConvIds.has(item.id);
          return (
            <div
              key={item.id}
              className={`group/conv conversation${item.id === selectedId ? ' selected' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(item.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelect(item.id);
                }
              }}
              onPointerMove={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                event.currentTarget.style.setProperty('--glass-x', `${event.clientX - rect.left}px`);
                event.currentTarget.style.setProperty('--glass-y', `${event.clientY - rect.top}px`);
              }}
            >
              <AvatarBadge
                kind={item.avatarKind}
                initials={item.initials}
                avatarUrl={item.avatarUrl}
              />
              <span className="convtext">
                <strong>{item.name}</strong>
                {draftText ? (
                  <small>
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      Bản nháp:{' '}
                    </span>
                    {draftText}
                  </small>
                ) : (
                  <small>{item.preview}</small>
                )}
              </span>
              <span className="convmeta">
                <small>{item.time}</small>
                <div className="flex items-center gap-1">
                  {!isRealtimeRoom(item.id) && <button
                    type="button"
                    aria-label={isPinned ? `Gỡ ghim ${item.name}` : `Ghim ${item.name} lên đầu`}
                    title={isPinned ? 'Gỡ ghim hội thoại' : 'Ghim lên đầu danh sách'}
                    onClick={(event) => {
                      event.stopPropagation();
                      onTogglePinConversation(item.id);
                    }}
                    className={cn(
                      'inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
                      isPinned
                        ? 'text-uth-deep opacity-100 hover:bg-uth-mint/70 dark:text-uth-mint'
                        : 'text-muted-foreground opacity-0 hover:bg-muted hover:text-foreground group-hover/conv:opacity-100 group-focus-within/conv:opacity-100',
                    )}
                  >
                    {isPinned ? (
                      <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>}
                  {isPinned && <Icon name="pin" size={14} />}
                  {item.unread ? <b>{item.unread}</b> : null}
                </div>
              </span>
            </div>
          );
        })
      )}
    </aside>
  );
}
