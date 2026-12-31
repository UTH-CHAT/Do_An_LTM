import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HardDrive, LayoutGrid, List, Search } from 'lucide-react';
import { useDropletLens } from '@/hooks/useDropletLens';
import { useSpringPill } from '@/hooks/useSpringPill';
import { trackSpecular } from '@/lib/specular';
import { cn } from '@/lib/utils';
import {
  deleteFiles,
  downloadFile,
  formatBytes,
  formatTotal,
  listFiles,
  matchesFilter,
  normalizeSearch,
  setFilePinned,
  sumSizes,
  type FileFilter,
  type FileSort,
  type StorageSnapshot,
  type StoredFile,
} from '@/services/files';
import { FileGrid, FileTable, RecentFiles } from './FileCollection';
import { FileDetailsPanel } from './FileDetailsPanel';
import { DeleteFilesDialog, StorageCleanupDialog } from './FileDialogs';
import type { FileActions } from './FileMenu';
import './files.css';

const FILTERS: { id: FileFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'document', label: 'Tài liệu' },
  { id: 'image', label: 'Hình ảnh' },
  { id: 'video', label: 'Video' },
  { id: 'other', label: 'Khác' },
  { id: 'pinned', label: 'Đã ghim' },
];

const byNewest = (a: StoredFile, b: StoredFile) => b.savedAt.localeCompare(a.savedAt);
const SORTERS: Record<FileSort, (a: StoredFile, b: StoredFile) => number> = {
  newest: byNewest,
  oldest: (a, b) => byNewest(b, a),
  largest: (a, b) => b.size - a.size || byNewest(a, b),
};

const RECENT_COUNT = 4;

interface FilesPageProps {
  ownerId: string;
  hasSourceMessage: (file: StoredFile) => boolean;
  onOpenSource: (file: StoredFile) => void;
  onNotify: (message: string) => void;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Kho tệp gặp lỗi.');

export function FilesPage({ ownerId, hasSourceMessage, onOpenSource, onNotify }: FilesPageProps) {
  const [storage, setStorage] = useState<StorageSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FileFilter>('all');
  const [sort, setSort] = useState<FileSort>('newest');
  const [view, setView] = useState<'list' | 'grid'>('list');
  const [query, setQuery] = useState('');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<StoredFile[] | null>(null);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [busy, setBusy] = useState(false);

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

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setStorage(await listFiles(ownerId));
    } catch (error) {
      setLoadError(messageOf(error));
    }
  }, [ownerId]);

  useEffect(() => {
    void load();
  }, [load]);

  const items = useMemo(() => storage?.items ?? [], [storage]);
  const visible = useMemo(() => {
    const needle = normalizeSearch(query);
    return items
      .filter((file) => matchesFilter(file, filter) && normalizeSearch(file.name).includes(needle))
      .sort(SORTERS[sort]);
  }, [filter, items, query, sort]);
  const recent = useMemo(() => [...items].sort(byNewest).slice(0, RECENT_COUNT), [items]);

  // Thao tác hàng loạt chỉ tác động lên tệp người dùng đang nhìn thấy.
  const selected = visible.filter((file) => checkedIds.has(file.id));
  const selectedIds = new Set(selected.map((file) => file.id));
  const openFile = items.find((file) => file.id === openId) ?? null;
  const showRecent = filter === 'all' && !query.trim() && recent.length > 0;

  function toggleSelect(id: string) {
    const next = new Set(selectedIds);
    if (!next.delete(id)) next.add(id);
    setCheckedIds(next);
  }

  async function togglePin(file: StoredFile) {
    try {
      setStorage(await setFilePinned(ownerId, file.id, !file.pinned));
    } catch (error) {
      onNotify(messageOf(error));
    }
  }

  async function removeFiles(ids: string[], keepPinned = false) {
    if (!storage) return;
    setBusy(true);
    try {
      const result = await deleteFiles(ownerId, ids, keepPinned);
      setStorage(result);
      setPendingDelete(null);
      const freed = formatBytes(sumSizes(
        storage.items.filter((file) => result.deletedIds.includes(file.id)),
      ));
      onNotify(result.failedIds.length > 0
        ? `Đã xóa ${result.deletedIds.length} tệp, ${result.failedIds.length} tệp không xóa được.`
        : `Đã xóa ${result.deletedIds.length} tệp, giải phóng ${freed}.`);
    } catch (error) {
      onNotify(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  const actions: FileActions = {
    onOpen: (file) => setOpenId(file.id),
    onTogglePin: (file) => void togglePin(file),
    onDownload: downloadFile,
    onDelete: (file) => setPendingDelete([file]),
  };
  const collection = { files: visible, actions, openId, selectedIds, onToggleSelect: toggleSelect };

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
            <p>Xem, tải xuống và dọn dẹp các tệp đã lưu.</p>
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
          <div className="fx-storage">
            <button
              type="button"
              className="fx-pill-btn is-glass"
              data-specular
              disabled={!storage}
              onClick={() => setCleanupOpen(true)}
            >
              <HardDrive size={17} aria-hidden="true" />
              Quản lý dung lượng
            </button>
            <span aria-live="polite">
              Đã lưu trên thiết bị: <b>{storage ? formatTotal(storage.usedBytes) : '…'}</b>
            </span>
          </div>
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

        {loadError ? (
          <div className="fx-empty" role="alert">
            <h2>Chưa mở được kho tệp</h2>
            <p>{loadError}</p>
            <button type="button" className="fx-pill-btn is-primary" data-specular onClick={() => void load()}>Thử lại</button>
          </div>
        ) : !storage ? (
          <p className="fx-empty" role="status">Đang tải danh sách tệp…</p>
        ) : items.length === 0 ? (
          <div className="fx-empty">
            <h2>Chưa có tệp nào</h2>
            <p>Tệp bạn gửi trong Trò chuyện sẽ được lưu và hiện ở đây.</p>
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
                <FileTable
                  {...collection}
                  onToggleAll={() => setCheckedIds(
                    selected.length === visible.length ? new Set() : new Set(visible.map((file) => file.id)),
                  )}
                />
              ) : (
                <FileGrid {...collection} />
              )}
            </section>
          </>
        )}
      </div>

      <div
        className={cn('fx-glass fx-bulk', selected.length > 0 && 'is-open')}
        role="region"
        aria-label="Thao tác hàng loạt"
        inert={selected.length === 0}
        data-specular
        data-no-lens
      >
        <span aria-live="polite">
          Đã chọn <b>{selected.length}</b> tệp · <b>{formatTotal(sumSizes(selected))}</b>
        </span>
        <button type="button" className="fx-pill-btn is-danger" data-specular onClick={() => setPendingDelete(selected)}>
          Xóa bản lưu trên thiết bị
        </button>
        <button type="button" className="fx-pill-btn is-glass" data-specular onClick={() => setCheckedIds(new Set())}>
          Bỏ chọn
        </button>
      </div>

      <FileDetailsPanel
        file={openFile}
        actions={actions}
        hasSourceMessage={hasSourceMessage}
        onOpenSource={onOpenSource}
        onClose={() => setOpenId(null)}
      />

      <div ref={lensLayerRef} className="fx-lens-layer" aria-hidden="true">
        <span ref={lensRef} className="fx-lens"><i /></span>
      </div>

      {pendingDelete && (
        <DeleteFilesDialog
          files={pendingDelete}
          busy={busy}
          onConfirm={() => void removeFiles(pendingDelete.map((file) => file.id))}
          onClose={() => setPendingDelete(null)}
        />
      )}
      {cleanupOpen && storage && (
        <StorageCleanupDialog
          storage={storage}
          busy={busy}
          onClean={(ids, keepPinned) => void removeFiles(ids, keepPinned)}
          onClose={() => setCleanupOpen(false)}
        />
      )}
    </section>
  );
}
