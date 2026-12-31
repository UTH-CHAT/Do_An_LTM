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
  getContentUrl,
  getExtension,
  getFileType,
  type FileType,
  type StoredFile,
} from '@/services/files';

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

export function FileTypeIcon({ file, size = 20 }: { file: StoredFile; size?: number }) {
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

export function FileTypeBadge({ file }: { file: StoredFile }) {
  const type = getFileType(file);
  return <span className="fx-badge" data-type={type}>{FILE_TYPE_LABELS[type]}</span>;
}

/** Khung xem trước: ảnh và phương tiện dùng nội dung thật, loại khác dùng hình đại diện theo định dạng. */
export function FilePreview({ file, controls = false }: { file: StoredFile; controls?: boolean }) {
  const type = getFileType(file);
  const url = getContentUrl(file.id);

  if (file.available && type === 'image') {
    return <img src={url} alt={controls ? `Xem trước ${file.name}` : ''} loading="lazy" draggable={false} />;
  }
  if (file.available && type === 'video') {
    return <video src={url} preload="metadata" controls={controls} muted={!controls} aria-label={file.name} />;
  }
  return (
    <span className="fx-sheet" data-type={type}>
      <FileTypeIcon file={file} size={34} />
      <span className="fx-sheet-ext">{getExtension(file.name).toUpperCase() || FILE_TYPE_LABELS[type]}</span>
      {controls && file.available && type === 'audio' && <audio src={url} controls preload="metadata" />}
    </span>
  );
}
