import { useEffect, useMemo, useState } from 'react';
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AVATAR_MAX_SIZE_MB, validateAvatarFile } from '@/services/profile';
import './profile.css';

type UploadStatus = 'preview' | 'uploading' | 'success' | 'error';

interface AvatarUploadDialogProps {
  file: File;
  onPickAnother: () => void;
  onClose: () => void;
  onUpload: (file: File) => Promise<void>;
}

const SUCCESS_CLOSE_MS = 1200;

/**
 * Hộp thoại xem trước và xác nhận ảnh đại diện. Dùng chung cho menu Avatar và trang Thông tin cá nhân.
 * Parent render lại bằng `key` mỗi khi chọn tệp mới để trạng thái luôn bắt đầu từ đầu.
 */
export function AvatarUploadDialog({ file, onPickAnother, onClose, onUpload }: AvatarUploadDialogProps) {
  const validationError = useMemo(() => validateAvatarFile(file), [file]);
  const [status, setStatus] = useState<UploadStatus>('preview');
  const [uploadError, setUploadError] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (validationError) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, validationError]);

  useEffect(() => {
    if (status !== 'success') return;
    const timer = window.setTimeout(onClose, SUCCESS_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [status, onClose]);

  const uploading = status === 'uploading';

  async function handleConfirm() {
    if (uploading || validationError) return;
    setStatus('uploading');
    setUploadError('');
    try {
      await onUpload(file);
      setStatus('success');
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Không thể cập nhật ảnh đại diện.');
      setStatus('error');
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !uploading) onClose();
      }}
    >
      <DialogContent
        className="pf-scope avatar-upload max-w-sm"
        onEscapeKeyDown={(event) => uploading && event.preventDefault()}
        onPointerDownOutside={(event) => uploading && event.preventDefault()}
        onInteractOutside={(event) => uploading && event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">Cập nhật ảnh đại diện</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            JPG, JPEG, PNG hoặc WEBP, tối đa {AVATAR_MAX_SIZE_MB} MB.
          </DialogDescription>
        </DialogHeader>

        {validationError ? (
          <div className="avatar-upload-msg is-error" role="alert">
            <CircleAlert aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        ) : (
          <div className="avatar-upload-preview">
            {previewUrl && (
              <img src={previewUrl} alt="Xem trước ảnh đại diện" className={uploading ? 'is-dim' : undefined} />
            )}
            {uploading && (
              <span className="avatar-upload-spinner" aria-hidden="true">
                <LoaderCircle />
              </span>
            )}
          </div>
        )}

        <div aria-live="polite" className="avatar-upload-live">
          {uploading && <p className="avatar-upload-msg">Đang tải ảnh lên…</p>}
          {status === 'success' && (
            <p className="avatar-upload-msg is-success">
              <CircleCheck aria-hidden="true" />
              <span>Đã cập nhật ảnh đại diện (mô phỏng, chưa đồng bộ máy chủ).</span>
            </p>
          )}
          {status === 'error' && (
            <p className="avatar-upload-msg is-error" role="alert">
              <CircleAlert aria-hidden="true" />
              <span>Tải ảnh thất bại: {uploadError}</span>
            </p>
          )}
        </div>

        <div className="pf-actions">
          {status === 'success' ? (
            <button type="button" className="pf-btn pf-btn-primary" onClick={onClose}>
              Xong
            </button>
          ) : (
            <>
              <button type="button" className="pf-btn pf-btn-ghost" onClick={onClose} disabled={uploading}>
                Hủy
              </button>
              {validationError ? (
                <button type="button" className="pf-btn pf-btn-primary" onClick={onPickAnother}>
                  Chọn ảnh khác
                </button>
              ) : (
                <>
                  <button type="button" className="pf-btn pf-btn-outline" onClick={onPickAnother} disabled={uploading}>
                    Chọn ảnh khác
                  </button>
                  <button
                    type="button"
                    className="pf-btn pf-btn-primary"
                    onClick={handleConfirm}
                    disabled={uploading}
                    aria-busy={uploading}
                  >
                    {uploading && <LoaderCircle className="pf-spin" aria-hidden="true" />}
                    {status === 'error' ? 'Thử lại' : 'Xác nhận'}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
