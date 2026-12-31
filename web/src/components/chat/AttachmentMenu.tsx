import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { FileText, Image, Mic, Plus, Video } from 'lucide-react';
import type { AttachmentItem, AttachmentKind } from '@/data/mockChat';
import { cn } from '@/lib/utils';
import { validateRealtimeFile } from '@/services/attachments';

export const MAX_IMAGES_PER_SEND = 40;
export const MAX_FILE_SIZE_MB = 100;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export interface AttachmentMenuProps {
  currentImageCount: number;
  realtimeMode?: boolean;
  onSelectAttachments: (attachments: AttachmentItem[]) => void;
  onValidationError: (message: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function detectKind(file: File, fallback: AttachmentKind): AttachmentKind {
  const lower = file.name.toLowerCase();
  if (file.type.startsWith('image/')) return 'picture';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return 'word';
  return fallback;
}

const menuItems: {
  id: string;
  label: string;
  subtitle: string;
  accept: string;
  fallbackKind: AttachmentKind;
  icon: typeof Image;
}[] = [
  {
    id: 'image',
    label: 'Gửi hình ảnh',
    subtitle: 'Tối đa 40 ảnh · PNG, JPG, WebP',
    accept: 'image/*',
    fallbackKind: 'picture',
    icon: Image,
  },
  {
    id: 'video',
    label: 'Gửi video',
    subtitle: 'Tối đa 100 MB · MP4, WebM, MOV',
    accept: 'video/*',
    fallbackKind: 'video',
    icon: Video,
  },
  {
    id: 'document',
    label: 'Chọn tệp / Thư mục nén',
    subtitle: 'Tối đa 100 MB · PDF, Word, ZIP, RAR, 7Z',
    accept: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.7z,.tar,.gz,.txt',
    fallbackKind: 'file',
    icon: FileText,
  },
  {
    id: 'audio',
    label: 'Tin nhắn thoại / Âm thanh',
    subtitle: 'Tối đa 100 MB · MP3, WAV, M4A, OGG',
    accept: 'audio/*',
    fallbackKind: 'audio',
    icon: Mic,
  },
];

export function AttachmentMenu({
  currentImageCount,
  realtimeMode = false,
  onSelectAttachments,
  onValidationError,
}: AttachmentMenuProps) {
  const [open, setOpen] = useState(false);
  const [activeOption, setActiveOption] = useState<(typeof menuItems)[number]>(menuItems[0]);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const visibleMenuItems = realtimeMode
    ? [
        {
          id: 'image',
          label: 'Gửi hình ảnh',
          subtitle: 'Tối đa 20 MB · PNG, JPG, WebP, GIF',
          accept: '.jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif',
          fallbackKind: 'picture' as AttachmentKind,
          icon: Image,
        },
        {
          id: 'document',
          label: 'Chọn tệp tài liệu',
          subtitle: 'Tối đa 50 MB · PDF, DOCX, XLSX',
          accept: '.pdf,.docx,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          fallbackKind: 'file' as AttachmentKind,
          icon: FileText,
        },
      ]
    : menuItems;

  useEffect(() => {
    if (!open) return;

    function handleOutside(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function triggerPicker(option: (typeof menuItems)[number]) {
    setActiveOption(option);
    setOpen(false);
    window.requestAnimationFrame(() => {
      if (!inputRef.current) return;
      inputRef.current.accept = option.accept;
      inputRef.current.multiple = option.fallbackKind === 'picture';
      inputRef.current.click();
    });
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const rawFiles = Array.from(event.target.files ?? []);
    if (rawFiles.length === 0) return;
    event.target.value = '';

    const errors: string[] = [];
    const validFiles: File[] = [];
    let imageCount = currentImageCount;

    for (const file of rawFiles) {
      const kind = detectKind(file, activeOption.fallbackKind);
      if (realtimeMode) {
        const err = validateRealtimeFile(file);
        if (err) {
          errors.push(err);
          continue;
        }
      } else if (file.size > MAX_FILE_SIZE_BYTES) {
        errors.push(`Tệp "${file.name}" vượt quá giới hạn tối đa ${MAX_FILE_SIZE_MB} MB.`);
        continue;
      }
      if (kind === 'picture') {
        if (imageCount >= MAX_IMAGES_PER_SEND) {
          errors.push(`Chỉ được tải lên tối đa ${MAX_IMAGES_PER_SEND} ảnh mỗi lần gửi.`);
          continue;
        }
        imageCount += 1;
      }
      validFiles.push(file);
    }

    if (errors.length > 0) {
      onValidationError(errors[0]);
    } else {
      onValidationError('');
    }

    if (validFiles.length === 0) return;

    Promise.all(
      validFiles.map(
        (file) =>
          new Promise<AttachmentItem>((resolve) => {
            const kind = detectKind(file, activeOption.fallbackKind);
            const originalName = file.webkitRelativePath || file.name;
            if (kind === 'picture') {
              if (realtimeMode) {
                resolve({
                  kind,
                  fileName: originalName,
                  size: formatFileSize(file.size),
                  previewUrl: URL.createObjectURL(file),
                  file,
                });
                return;
              }
              const reader = new FileReader();
              reader.onload = () => {
                resolve({
                  kind,
                  fileName: originalName,
                  size: formatFileSize(file.size),
                  previewUrl:
                    typeof reader.result === 'string'
                      ? reader.result
                      : URL.createObjectURL(file),
                  file,
                });
              };
              reader.onerror = () => {
                resolve({
                  kind,
                  fileName: originalName,
                  size: formatFileSize(file.size),
                  previewUrl: URL.createObjectURL(file),
                  file,
                });
              };
              reader.readAsDataURL(file);
              return;
            }

            resolve({
              kind,
              fileName: originalName,
              size: formatFileSize(file.size),
              previewUrl: URL.createObjectURL(file),
              file,
            });
          }),
      ),
    ).then((items) => {
      if (items.length > 0) {
        onSelectAttachments(items);
      }
    });
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={open ? 'Đóng menu đính kèm' : 'Đính kèm ảnh, video, tài liệu hoặc âm thanh'}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Đính kèm nội dung"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex h-10 w-10 items-center justify-center rounded-full text-foreground transition-all duration-200 hover:bg-uth-mint-soft hover:text-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line motion-reduce:transition-none dark:hover:bg-uth-deeper dark:hover:text-uth-mint',
          open && 'bg-uth-mint-soft text-uth-deep dark:bg-uth-deeper dark:text-uth-mint',
        )}
      >
        <Plus
          className={cn(
            'h-5 w-5 transition-transform duration-200 motion-reduce:transition-none',
            open && 'rotate-45',
          )}
          aria-hidden="true"
        />
      </button>

      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={handleFileChange}
      />

      {open && (
        <div
          role="menu"
          aria-label="Chọn loại nội dung đính kèm"
          className="absolute bottom-full left-0 z-40 mb-3 w-64 rounded-2xl border border-border bg-card p-2 text-card-foreground shadow-xl animate-scale-in motion-reduce:animate-none"
        >
          <p className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Đính kèm nội dung
          </p>
          <div className="space-y-1">
            {visibleMenuItems.map((item) => {
              const ItemIcon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => triggerPicker(item)}
                  className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-uth-mint-soft/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:bg-uth-deeper/70"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-uth-mint-soft text-uth-deep transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none dark:bg-uth-deeper dark:text-uth-mint">
                    <ItemIcon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {item.label}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.subtitle}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
