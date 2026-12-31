import { useMemo, useState, type ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { DialogOverlay, DialogPortal } from '@/components/ui/dialog';
import {
  formatBytes,
  formatTotal,
  getStorageGroup,
  sumSizes,
  type StorageGroup,
  type StorageSnapshot,
  type StoredFile,
} from '@/services/files';

interface GlassDialogProps {
  title: string;
  description: string;
  role?: 'dialog' | 'alertdialog';
  className?: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}

function GlassDialog({ title, description, role, className = '', busy, onClose, children }: GlassDialogProps) {
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogPortal>
        <DialogOverlay className="bg-[#0b2f29]/30 backdrop-blur-[3px]" />
        <DialogPrimitive.Content role={role} className={`fx-scope fx-glass fx-dialog ${className}`} data-specular>
          <header className="fx-dialog-head">
            <div>
              <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
              <DialogPrimitive.Description>{description}</DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close className="fx-icon-btn" aria-label="Đóng hộp thoại" disabled={busy}>
              <X size={19} aria-hidden="true" />
            </DialogPrimitive.Close>
          </header>
          {children}
        </DialogPrimitive.Content>
      </DialogPortal>
    </DialogPrimitive.Root>
  );
}

interface DeleteDialogProps {
  files: StoredFile[];
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function DeleteFilesDialog({ files, busy, onConfirm, onClose }: DeleteDialogProps) {
  const pinnedCount = files.filter((file) => file.pinned).length;
  const subject = files.length === 1 ? `"${files[0].name}"` : `${files.length} tệp`;
  return (
    <GlassDialog
      role="alertdialog"
      className="is-small"
      title="Xóa vĩnh viễn?"
      description={`${subject} (${formatTotal(sumSizes(files))}) sẽ bị xóa khỏi ổ cứng và không khôi phục được.${
        pinnedCount > 0 ? ` Trong đó có ${pinnedCount} tệp đã ghim.` : ''}`}
      busy={busy}
      onClose={onClose}
    >
      <footer className="fx-dialog-foot is-end">
        <button type="button" className="fx-pill-btn is-glass" data-specular disabled={busy} onClick={onClose}>Hủy</button>
        <button type="button" className="fx-pill-btn is-danger" data-specular disabled={busy} onClick={onConfirm}>
          {busy ? 'Đang xóa…' : 'Xóa vĩnh viễn'}
        </button>
      </footer>
    </GlassDialog>
  );
}

type CleanupKey = StorageGroup | 'old';

const GROUPS: { id: StorageGroup; label: string }[] = [
  { id: 'media', label: 'Video & Hình ảnh' },
  { id: 'archive', label: 'Tệp nén & Khác' },
  { id: 'document', label: 'Tài liệu' },
];

const OPTIONS: { id: CleanupKey; label: string }[] = [
  { id: 'media', label: 'Video & Hình ảnh' },
  { id: 'archive', label: 'Tệp nén & Khác' },
  { id: 'document', label: 'Tài liệu (PDF, Word, Excel)' },
  { id: 'old', label: 'Tệp cũ hơn 30 ngày' },
];

const OLD_FILE_MS = 30 * 86_400_000;

interface CleanupDialogProps {
  storage: StorageSnapshot;
  busy: boolean;
  onClean: (ids: string[], keepPinned: boolean) => void;
  onClose: () => void;
}

export function StorageCleanupDialog({ storage, busy, onClean, onClose }: CleanupDialogProps) {
  const [checked, setChecked] = useState<Set<CleanupKey>>(() => new Set());
  const [keepPinned, setKeepPinned] = useState(true);
  const [openedAt] = useState(() => Date.now());

  const usage = useMemo(
    () => GROUPS.map((group) => ({
      ...group,
      bytes: sumSizes(storage.items.filter((file) => getStorageGroup(file) === group.id)),
    })),
    [storage.items],
  );

  const removable = storage.items.filter((file) => !keepPinned || !file.pinned);
  const matches = (file: StoredFile, key: CleanupKey) =>
    key === 'old'
      ? openedAt - new Date(file.savedAt).getTime() > OLD_FILE_MS
      : getStorageGroup(file) === key;
  // Một tệp khớp nhiều mục chỉ được tính một lần.
  const targets = removable.filter((file) => [...checked].some((key) => matches(file, key)));

  function toggle(key: CleanupKey) {
    setChecked((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  return (
    <GlassDialog
      title="Quản lý & Dọn dẹp dung lượng"
      description="Chọn loại dữ liệu cần xóa khỏi ổ cứng. Tệp đã xóa không khôi phục được."
      busy={busy}
      onClose={onClose}
    >
      <section className="fx-usage" aria-label="Dung lượng đang dùng">
        <p className="fx-usage-total">
          <strong>{formatTotal(storage.usedBytes)}</strong> / {formatBytes(storage.quotaBytes)}
          <span>Còn trống {formatBytes(storage.availableBytes)}</span>
        </p>
        <div className="fx-usage-bar" aria-hidden="true">
          {usage.filter((group) => group.bytes > 0).map((group) => (
            <span
              key={group.id}
              data-group={group.id}
              title={`${group.label}: ${formatBytes(group.bytes)}`}
              style={{ width: `${(group.bytes / storage.quotaBytes) * 100}%` }}
            />
          ))}
        </div>
        <ul className="fx-legend">
          {usage.map((group) => (
            <li key={group.id}>
              <i data-group={group.id} aria-hidden="true" />
              {group.label} <b>{formatBytes(group.bytes)}</b>
            </li>
          ))}
        </ul>
      </section>

      <fieldset className="fx-options" disabled={busy}>
        <legend>Dữ liệu cần dọn</legend>
        {OPTIONS.map((option) => {
          const files = removable.filter((file) => matches(file, option.id));
          return (
            <label key={option.id}>
              <input type="checkbox" checked={checked.has(option.id)} onChange={() => toggle(option.id)} />
              <span>{option.label}</span>
              <small>{files.length} tệp · {formatBytes(sumSizes(files))}</small>
            </label>
          );
        })}
      </fieldset>

      <footer className="fx-dialog-foot">
        <button
          type="button"
          role="switch"
          aria-checked={keepPinned}
          className="fx-switch"
          disabled={busy}
          onClick={() => setKeepPinned((value) => !value)}
        >
          <i aria-hidden="true" />
          Giữ lại tệp đã ghim
        </button>
        <div className="fx-dialog-actions">
          <button type="button" className="fx-pill-btn is-glass" data-specular disabled={busy} onClick={onClose}>Hủy</button>
          <button
            type="button"
            className="fx-pill-btn is-primary"
            data-specular
            disabled={busy || targets.length === 0}
            onClick={() => onClean(targets.map((file) => file.id), keepPinned)}
          >
            {busy ? 'Đang dọn…' : `Dọn ngay (${formatTotal(sumSizes(targets))})`}
          </button>
        </div>
      </footer>
    </GlassDialog>
  );
}
