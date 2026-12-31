import { useEffect, useRef, type MouseEvent } from 'react';
import { Download, Pin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatBytes, type StoredFile } from '@/services/files';
import { FileMenu, type FileActions } from './FileMenu';
import { FileName, FilePreview, FileTypeBadge, FileTypeIcon } from './FileVisual';
import { formatDate, formatDateTime, formatRelative } from './fileDates';

interface CollectionProps {
  files: StoredFile[];
  actions: FileActions;
  openId: string | null;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
}

/** Nhấp vào nút, ô chọn trong hàng/thẻ không được mở bảng chi tiết. */
function openUnlessControl(event: MouseEvent<HTMLElement>, open: () => void) {
  if (!(event.target as Element).closest('button, input, label')) open();
}

function PinButton({ file, actions }: { file: StoredFile; actions: FileActions }) {
  return (
    <button
      type="button"
      className={cn('fx-icon-btn', file.pinned && 'is-pinned')}
      aria-pressed={file.pinned}
      aria-label={`Ghim ${file.name}`}
      title={file.pinned ? 'Bỏ ghim' : 'Ghim'}
      onClick={() => actions.onTogglePin(file)}
    >
      <Pin size={17} fill={file.pinned ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
  );
}

export function RecentFiles({ files, actions }: { files: StoredFile[]; actions: FileActions }) {
  return (
    <div className="fx-recent">
      {files.map((file) => (
        <article
          key={file.id}
          className="fx-glass fx-recent-card"
          data-specular
          data-no-lens
          onClick={(event) => openUnlessControl(event, () => actions.onOpen(file))}
        >
          <FileTypeIcon file={file} size={22} />
          <div className="fx-card-text">
            <button type="button" className="fx-name" onClick={() => actions.onOpen(file)}><FileName name={file.name} /></button>
            <span className="fx-meta">{formatBytes(file.size)} · {formatRelative(file.savedAt)}</span>
          </div>
          <FileMenu file={file} actions={actions} />
        </article>
      ))}
    </div>
  );
}

export function FileTable({
  files,
  actions,
  openId,
  selectedIds,
  onToggleSelect,
  onToggleAll,
}: CollectionProps & { onToggleAll: () => void }) {
  const allRef = useRef<HTMLInputElement>(null);
  const allSelected = files.length > 0 && files.every((file) => selectedIds.has(file.id));
  const someSelected = files.some((file) => selectedIds.has(file.id));

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = someSelected && !allSelected;
  }, [allSelected, someSelected]);

  return (
    <div className="fx-glass fx-table-wrap" data-no-lens>
      <table className="fx-table">
        <thead>
          <tr>
            <th scope="col" className="col-check">
              <input
                ref={allRef}
                type="checkbox"
                aria-label="Chọn tất cả tệp đang hiển thị"
                checked={allSelected}
                onChange={onToggleAll}
              />
            </th>
            <th scope="col">Tên tệp</th>
            <th scope="col" className="col-type">Loại tệp</th>
            <th scope="col" className="col-date">Ngày lưu</th>
            <th scope="col" className="col-size">Dung lượng</th>
            <th scope="col" className="col-actions">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {files.map((file) => (
            <tr
              key={file.id}
              className={cn(selectedIds.has(file.id) && 'is-selected', openId === file.id && 'is-open')}
              onClick={(event) => openUnlessControl(event, () => actions.onOpen(file))}
            >
              <td className="col-check">
                <input
                  type="checkbox"
                  aria-label={`Chọn ${file.name}`}
                  checked={selectedIds.has(file.id)}
                  onChange={() => onToggleSelect(file.id)}
                />
              </td>
              <td>
                <div className="fx-name-cell">
                  <FileTypeIcon file={file} />
                  <button type="button" className="fx-name" onClick={() => actions.onOpen(file)}><FileName name={file.name} /></button>
                </div>
              </td>
              <td className="col-type"><FileTypeBadge file={file} /></td>
              <td className="col-date" title={formatDateTime(file.savedAt)}>{formatDate(file.savedAt)}</td>
              <td className="col-size">{file.available ? formatBytes(file.size) : 'Thiếu tệp'}</td>
              <td className="col-actions">
                <div className="fx-row-actions">
                  <button
                    type="button"
                    className="fx-icon-btn"
                    aria-label={`Tải xuống ${file.name}`}
                    title="Tải xuống"
                    disabled={!file.available}
                    onClick={() => actions.onDownload(file)}
                  >
                    <Download size={17} aria-hidden="true" />
                  </button>
                  <PinButton file={file} actions={actions} />
                  <FileMenu file={file} actions={actions} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FileGrid({ files, actions, openId, selectedIds, onToggleSelect }: CollectionProps) {
  return (
    <div className="fx-grid">
      {files.map((file) => (
        <article
          key={file.id}
          className={cn(
            'fx-grid-card',
            selectedIds.has(file.id) && 'is-selected',
            openId === file.id && 'is-open',
          )}
          data-specular
          data-no-lens
          onClick={(event) => openUnlessControl(event, () => actions.onOpen(file))}
        >
          <div className="fx-thumb"><FilePreview file={file} /></div>
          <label className="fx-grid-check">
            <input
              type="checkbox"
              aria-label={`Chọn ${file.name}`}
              checked={selectedIds.has(file.id)}
              onChange={() => onToggleSelect(file.id)}
            />
          </label>
          <button type="button" className="fx-name" onClick={() => actions.onOpen(file)}><FileName name={file.name} /></button>
          <div className="fx-grid-foot">
            <span className="fx-meta">
              {file.available ? formatBytes(file.size) : 'Thiếu tệp'} · {formatDate(file.savedAt)}
            </span>
            <span className="fx-row-actions">
              <PinButton file={file} actions={actions} />
              <FileMenu file={file} actions={actions} />
            </span>
          </div>
        </article>
      ))}
    </div>
  );
}
