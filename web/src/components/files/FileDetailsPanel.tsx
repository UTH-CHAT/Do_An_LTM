import { useEffect, useRef, useState } from 'react';
import { Pin, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FILE_TYPE_LABELS, formatBytes, getFileType, type FileEntry } from '@/services/files';
import type { FileActions } from './FileMenu';
import { FileName, FilePreview } from './FileVisual';
import { formatDateTime } from './fileDates';

interface FileDetailsPanelProps {
  file: FileEntry | null;
  actions: FileActions;
  getSignal: () => AbortSignal;
  hasSourceMessage: (file: FileEntry) => boolean;
  onOpenSource: (file: FileEntry) => void;
  onClose: () => void;
}

export function FileDetailsPanel({
  file,
  actions,
  getSignal,
  hasSourceMessage,
  onOpenSource,
  onClose,
}: FileDetailsPanelProps) {
  // Giữ nội dung cũ trong lúc bảng trượt ra ngoài.
  const [shown, setShown] = useState(file);
  if (file && file !== shown) setShown(file);

  const closeRef = useRef<HTMLButtonElement>(null);
  const openId = file?.id ?? null;

  useEffect(() => {
    if (!openId) return;
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [openId]);

  const canOpenSource = shown ? hasSourceMessage(shown) : false;

  return (
    <aside
      className={cn('fx-panel', file && 'is-open')}
      aria-label="Chi tiết tệp"
      inert={!file}
      data-no-lens
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <header className="fx-panel-head">
        <h2>Chi tiết tệp</h2>
        <button ref={closeRef} type="button" className="fx-icon-btn" aria-label="Đóng chi tiết tệp" onClick={onClose}>
          <X size={19} aria-hidden="true" />
        </button>
      </header>
      {shown && (
        <div className="fx-panel-body">
          <div className="fx-preview"><FilePreview key={shown.id} file={shown} getSignal={getSignal} describe /></div>
          <h3 className="fx-panel-name"><FileName name={shown.name} /></h3>
          <dl className="fx-facts">
            <div><dt>Loại tệp</dt><dd>{FILE_TYPE_LABELS[getFileType(shown)]}</dd></div>
            <div><dt>Dung lượng</dt><dd>{formatBytes(shown.size)}</dd></div>
            <div><dt>Ngày gửi</dt><dd>{formatDateTime(shown.sentAt)}</dd></div>
            <div><dt>Người gửi</dt><dd>{shown.senderLabel}</dd></div>
            <div><dt>Phòng</dt><dd>{shown.roomName}</dd></div>
          </dl>
          <button
            type="button"
            className="fx-pill-btn is-primary"
            data-specular
            onClick={() => actions.onDownload(shown)}
          >
            Tải xuống
          </button>
          <button
            type="button"
            className="fx-pill-btn is-glass"
            data-specular
            disabled={!canOpenSource}
            aria-describedby={canOpenSource ? undefined : 'fx-source-note'}
            onClick={() => onOpenSource(shown)}
          >
            Đi đến tin nhắn gốc
          </button>
          {!canOpenSource && (
            <p id="fx-source-note" className="fx-note">Không tìm thấy phòng chứa tin nhắn này.</p>
          )}
          <button
            type="button"
            className={cn('fx-pin-btn', shown.pinned && 'is-pinned')}
            aria-pressed={shown.pinned}
            onClick={() => actions.onTogglePin(shown)}
          >
            <Pin size={16} fill={shown.pinned ? 'currentColor' : 'none'} aria-hidden="true" />
            {shown.pinned ? 'Bỏ ghim tệp' : 'Ghim tệp'}
          </button>
        </div>
      )}
    </aside>
  );
}
