import { useMemo, useRef, useState } from 'react';
import { LayoutGrid, List, Search } from 'lucide-react';
import type { ConversationItem } from '@/data/mockChat';
import { useAbortSignal } from '@/hooks/useAbortSignal';
import { useDropletLens } from '@/hooks/useDropletLens';
import { useSharedFiles } from '@/hooks/useSharedFiles';
import { useSpringPill } from '@/hooks/useSpringPill';
import { compareSeq } from '@/lib/messageTimeline';
import { trackSpecular } from '@/lib/specular';
import { downloadAttachment } from '@/services/attachments';
import { toServerId } from '@/services/conversations';
import {
  formatBytes,
  loadPinnedIds,
  matchesFilter,
  normalizeSearch,
  setFilePinned,
  type FileEntry,
  type FileFilter,
  type FileSort,
  type SharedFile,
} from '@/services/files';
import { SessionEndedError } from '@/services/session';
import { FileGrid, FileTable, RecentFiles } from './FileCollection';
import { FileDetailsPanel } from './FileDetailsPanel';
import type { FileActions } from './FileMenu';
import './files.css';

const FILTERS: { id: FileFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'document', label: 'Tài liệu' },
  { id: 'image', label: 'Hình ảnh' },
  { id: 'pinned', label: 'Đã ghim' },
];

// Id tăng dần theo lúc tải lên, và không trùng như thời gian (chỉ chính xác tới giây).
const byNewest = (a: FileEntry, b: FileEntry) => compareSeq(b.id, a.id);
const SORTERS: Record<FileSort, (a: FileEntry, b: FileEntry) => number> = {
  newest: byNewest,
  oldest: (a, b) => byNewest(b, a),
  largest: (a, b) => b.size - a.size || byNewest(a, b),
};

const RECENT_COUNT = 4;

interface FilesPageProps {
  /** `null` với tài khoản demo, vốn không có dữ liệu trên backend. */
  accountId: string | null;
  rooms: readonly ConversationItem[];
  /** Tệp thấy trong các tin đã nhận, để biết khi nào cần tải lại. */
  sentAttachmentIds: readonly string[];
  hasSourceMessage: (file: SharedFile) => boolean;
  onOpenSource: (file: SharedFile) => void;
  onNotify: (message: string) => void;
}

const NO_FILES: SharedFile[] = [];

export function FilesPage({
  accountId,
  rooms,
  sentAttachmentIds,
  hasSourceMessage,
  onOpenSource,
  onNotify,
}: FilesPageProps) {
  const roomsKey = rooms.map((room) => room.id).sort().join(',');
  const { files, error, retry } = useSharedFiles({
    accountId,
    conversationId: null,
    sentAttachmentIds,
    roomsKey,
  });
  // Phòng từng thấy mà nay không còn: ẩn tệp ngay, không chờ API. Phòng chưa từng thấy (vừa được thêm) vẫn hiện.
  const [seenRoomIds, setSeenRoomIds] = useState<ReadonlySet<string>>(() => new Set());
  if (rooms.some((room) => !seenRoomIds.has(room.id))) {
    setSeenRoomIds(new Set([...seenRoomIds, ...rooms.map((room) => room.id)]));
  }
  const getSignal = useAbortSignal();
  const [pinnedIds, setPinnedIds] = useState(() => loadPinnedIds(accountId ?? ''));
  const [filter, setFilter] = useState<FileFilter>('all');
  const [sort, setSort] = useState<FileSort>('newest');
  const [view, setView] = useState<'list' | 'grid'>('list');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const rootRef = useRef<HTMLElement>(null);
  const lensLayerRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const filterPillRef = useRef<HTMLSpanElement>(null);

  useDropletLens(rootRef, lensLayerRef, lensRef);
  useSpringPill({
    containerRef: filterRef,
    pillRef: filterPillRef,
    axis: 'x',
    activeKey: filter,
    onSelect: (key) => setFilter(key as FileFilter),
  });

  const items = useMemo<FileEntry[]>(() => {
    const roomNames = new Map(rooms.map((room) => [room.id, room.name]));
    return (files ?? NO_FILES)
      .filter((file) => roomNames.has(file.conversationId) || !seenRoomIds.has(file.conversationId))
      .map((file) => ({
        ...file,
        pinned: pinnedIds.has(file.id),
        senderLabel: file.uploaderId === accountId ? 'Bạn' : file.uploaderName,
        roomName: roomNames.get(file.conversationId) ?? `Phòng #${toServerId(file.conversationId)}`,
      }));
  }, [accountId, files, pinnedIds, rooms, seenRoomIds]);
  const visible = useMemo(() => {
    const needle = normalizeSearch(query);
    return items
      .filter((file) => matchesFilter(file, filter) && normalizeSearch(file.name).includes(needle))
      .sort(SORTERS[sort]);
  }, [filter, items, query, sort]);
  const recent = useMemo(() => [...items].sort(byNewest).slice(0, RECENT_COUNT), [items]);

  const openFile = items.find((file) => file.id === openId) ?? null;
  const showRecent = filter === 'all' && !query.trim() && recent.length > 0;

  function togglePin(file: FileEntry) {
    if (!accountId) return;
    try {
      setPinnedIds(setFilePinned(accountId, file.id, !file.pinned));
    } catch {
      onNotify('Trình duyệt không cho lưu ghim.');
    }
  }

  function download(file: FileEntry) {
    const signal = getSignal();
    downloadAttachment(file.id, file.name, formatBytes(file.size), signal).catch((reason: unknown) => {
      if (signal.aborted || reason instanceof SessionEndedError) return;
      onNotify(`Không tải xuống được "${file.name}". Vui lòng thử lại.`);
    });
  }

  const actions: FileActions = {
    onOpen: (file) => setOpenId(file.id),
    onTogglePin: togglePin,
    onDownload: download,
  };
  const collection = { files: visible, actions, openId };

  return (
    <section
      ref={rootRef}
      className="workspace-full-panel fx-scope fx-page"
      aria-labelledby="files-title"
      onPointerMove={trackSpecular}
    >
      <div className="fx-scroll">
        <header className="fx-header">
          <div className="fx-heading">
            <h1 id="files-title">Tệp</h1>
            <p>Tệp bạn đã gửi và nhận trong các phòng trò chuyện.</p>
          </div>
          <label className="fx-search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              placeholder="Tìm theo tên tệp"
              aria-label="Tìm theo tên tệp"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </header>

        <div className="fx-toolbar">
          <div ref={filterRef} className="fx-filters" role="group" aria-label="Lọc theo loại tệp">
            <span ref={filterPillRef} className="fx-filter-pill" aria-hidden="true" />
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-pill-key={item.id}
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="fx-view-tools">
            <div className="fx-view-toggle" role="group" aria-label="Chế độ xem">
              <button type="button" aria-label="Xem dạng lưới" title="Lưới" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>
                <LayoutGrid size={17} aria-hidden="true" />
              </button>
              <button type="button" aria-label="Xem dạng danh sách" title="Danh sách" aria-pressed={view === 'list'} onClick={() => setView('list')}>
                <List size={17} aria-hidden="true" />
              </button>
            </div>
            <select aria-label="Sắp xếp" value={sort} onChange={(event) => setSort(event.target.value as FileSort)}>
              <option value="newest">Mới nhất</option>
              <option value="oldest">Cũ nhất</option>
              <option value="largest">Dung lượng lớn nhất</option>
            </select>
          </div>
        </div>

        {error && files && (
          <p className="fx-stale" role="alert">
            <span>Chưa cập nhật được danh sách. {error}</span>
            <button type="button" onClick={retry}>Thử lại</button>
          </p>
        )}

        {!accountId ? (
          <div className="fx-empty">
            <h2>Chưa có tệp nào</h2>
            <p>Tài khoản demo không kết nối máy chủ nên không có tệp. Hãy đăng nhập bằng tài khoản UTH.</p>
          </div>
        ) : error && !files ? (
          <div className="fx-empty" role="alert">
            <h2>Chưa tải được danh sách tệp</h2>
            <p>{error}</p>
            <button type="button" className="fx-pill-btn is-primary" data-specular onClick={retry}>Thử lại</button>
          </div>
        ) : !files ? (
          <p className="fx-empty" role="status">Đang tải danh sách tệp…</p>
        ) : items.length === 0 ? (
          <div className="fx-empty">
            <h2>Chưa có tệp nào</h2>
            <p>Ảnh và tài liệu được gửi trong các phòng của bạn sẽ hiện ở đây.</p>
          </div>
        ) : (
          <>
            {showRecent && (
              <section aria-labelledby="files-recent">
                <h2 id="files-recent">Gần đây</h2>
                <RecentFiles files={recent} actions={actions} />
              </section>
            )}
            <section aria-labelledby="files-all">
              <h2 id="files-all">
                {filter === 'all' ? 'Tất cả tệp' : FILTERS.find((item) => item.id === filter)?.label}
                <span>{visible.length}</span>
              </h2>
              {visible.length === 0 ? (
                <p className="fx-empty">Không có tệp nào khớp với bộ lọc hoặc từ khóa.</p>
              ) : view === 'list' ? (
                <FileTable {...collection} />
              ) : (
                <FileGrid {...collection} getSignal={getSignal} />
              )}
            </section>
          </>
        )}
      </div>

      <FileDetailsPanel
        file={openFile}
        actions={actions}
        getSignal={getSignal}
        hasSourceMessage={hasSourceMessage}
        onOpenSource={onOpenSource}
        onClose={() => setOpenId(null)}
      />

      <div ref={lensLayerRef} className="fx-lens-layer" aria-hidden="true">
        <span ref={lensRef} className="fx-lens"><i /></span>
      </div>
    </section>
  );
}
