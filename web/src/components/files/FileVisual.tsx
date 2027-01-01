import { Fragment } from 'react';
import {
  File,
  FileArchive,
  FileImage,
  FileMusic,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Presentation,
  type LucideIcon,
} from 'lucide-react';
import {
  FILE_TYPE_LABELS,
  getExtension,
  getFileType,
  type FileType,
  type SharedFile,
} from '@/services/files';
import { AttachmentImage } from './AttachmentImage';

const ICONS: Record<FileType, LucideIcon> = {
  pdf: FileText,
  word: FileText,
  excel: FileSpreadsheet,
  powerpoint: Presentation,
  text: FileText,
  image: FileImage,
  video: FileVideo,
  audio: FileMusic,
  archive: FileArchive,
  other: File,
};

export function FileTypeIcon({ file, size = 20 }: { file: SharedFile; size?: number }) {
  const type = getFileType(file);
  const TypeIcon = ICONS[type];
  return (
    <span className="fx-type-icon" data-type={type} aria-hidden="true">
      <TypeIcon size={size} strokeWidth={1.8} />
    </span>
  );
}

/** Tên tệp đầy đủ; ưu tiên xuống dòng sau dấu _ hoặc - thay vì cắt giữa từ. */
export function FileName({ name }: { name: string }) {
  return name.split(/(?<=[_-])/).map((part, index) => (
    <Fragment key={index}>{index > 0 && <wbr />}{part}</Fragment>
  ));
}

export function FileTypeBadge({ file }: { file: SharedFile }) {
  const type = getFileType(file);
  return <span className="fx-badge" data-type={type}>{FILE_TYPE_LABELS[type]}</span>;
}

interface FilePreviewProps {
  file: SharedFile;
  getSignal: () => AbortSignal;
  describe?: boolean;
}

/** Khung xem trước: ảnh dùng nội dung thật, loại khác dùng hình đại diện theo định dạng. */
export function FilePreview({ file, getSignal, describe = false }: FilePreviewProps) {
  const type = getFileType(file);
  const sheet = (
    <span className="fx-sheet" data-type={type}>
      <FileTypeIcon file={file} size={34} />
      <span className="fx-sheet-ext">{getExtension(file.name).toUpperCase() || FILE_TYPE_LABELS[type]}</span>
    </span>
  );
  if (type !== 'image') return sheet;
  return (
    <AttachmentImage
      attachmentId={file.id}
      alt={describe ? `Xem trước ${file.name}` : ''}
      getSignal={getSignal}
      fallback={sheet}
    />
  );
}
