import type { MouseEvent } from 'react';
import { Download, Pin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatBytes, type FileEntry } from '@/services/files';
import { FileMenu, type FileActions } from './FileMenu';
import { FileName, FilePreview, FileTypeBadge, FileTypeIcon } from './FileVisual';
import { formatDate, formatDateTime, formatRelative } from './fileDates';

interface CollectionProps {
  files: FileEntry[];
  actions: FileActions;
  openId: string | null;
}

/** Nhấp vào nút trong hàng/thẻ không được mở bảng chi tiết. */
function openUnlessControl(event: MouseEvent<HTMLElement>, open: () => void) {
  if (!(event.target as Element).closest('button')) open();
}

function PinButton({ file, actions }: { file: FileEntry; actions: FileActions }) {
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

/** Người gửi và phòng của tệp. */
function FileOrigin({ file }: { file: FileEntry }) {
  return <span className="fx-meta fx-origin">{file.senderLabel} · {file.roomName}</span>;
}

export function RecentFiles({ files, actions }: { files: FileEntry[]; actions: FileActions }) {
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
            <span className="fx-meta">{formatBytes(file.size)} · {formatRelative(file.sentAt)}</span>
            <FileOrigin file={file} />
          </div>
          <FileMenu file={file} actions={actions} />
        </article>
      ))}
    </div>
  );
}

export function FileTable({ files, actions, openId }: CollectionProps) {
  return (
    <div className="fx-glass fx-table-wrap" data-no-lens>
      <table className="fx-table">
        <thead>
          <tr>
            <th scope="col">Tên tệp</th>
            <th scope="col" className="col-type">Loại tệp</th>
            <th scope="col" className="col-date">Ngày gửi</th>
            <th scope="col" className="col-size">Dung lượng</th>
            <th scope="col" className="col-actions">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {files.map((file) => (
            <tr
              key={file.id}
              className={cn(openId === file.id && 'is-open')}
              onClick={(event) => openUnlessControl(event, () => actions.onOpen(file))}
            >
              <td>
                <div className="fx-name-cell">
                  <FileTypeIcon file={file} />
                  <div className="fx-card-text">
                    <button type="button" className="fx-name" onClick={() => actions.onOpen(file)}><FileName name={file.name} /></button>
                    <FileOrigin file={file} />
                  </div>
                </div>
              </td>
              <td className="col-type"><FileTypeBadge file={file} /></td>
              <td className="col-date" title={formatDateTime(file.sentAt)}>{formatDate(file.sentAt)}</td>
              <td className="col-size">{formatBytes(file.size)}</td>
              <td className="col-actions">
                <div className="fx-row-actions">
                  <button
                    type="button"
                    className="fx-icon-btn"
                    aria-label={`Tải xuống ${file.name}`}
                    title="Tải xuống"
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

export function FileGrid({
  files,
  actions,
  openId,
  getSignal,
}: CollectionProps & { getSignal: () => AbortSignal }) {
  return (
    <div className="fx-grid">
      {files.map((file) => (
        <article
          key={file.id}
          className={cn('fx-grid-card', openId === file.id && 'is-open')}
          data-specular
          data-no-lens
          onClick={(event) => openUnlessControl(event, () => actions.onOpen(file))}
        >
          <div className="fx-thumb"><FilePreview file={file} getSignal={getSignal} /></div>
          <button type="button" className="fx-name" onClick={() => actions.onOpen(file)}><FileName name={file.name} /></button>
          <FileOrigin file={file} />
          <div className="fx-grid-foot">
            <span className="fx-meta">
              {formatBytes(file.size)} · {formatDate(file.sentAt)}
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
