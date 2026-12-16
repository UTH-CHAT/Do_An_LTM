interface SaveFilePickerOptions {
  suggestedName?: string;
}

interface WritableFileStreamLike {
  write: (data: Blob) => Promise<void>;
  close: () => Promise<void>;
}

interface FileSystemFileHandleLike {
  createWritable: () => Promise<WritableFileStreamLike>;
}

type WindowWithSavePicker = Window & {
  showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandleLike>;
};

async function resolveBlob(fileName: string, url?: string, fallbackInfo?: string): Promise<Blob> {
  if (url) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return await response.blob();
      }
    } catch {
      // Fallback to mock blob below
    }
  }

  return new Blob(
    [`UTH CHAT — Tệp đính kèm mẫu: ${fileName}${fallbackInfo ? ` (${fallbackInfo})` : ''}\n`],
    { type: 'application/octet-stream' },
  );
}

/**
 * Mở hộp thoại "Save As" của hệ điều hành (trên Chrome/Edge) để người dùng chọn thư mục lưu
 * hoặc bấm Hủy nếu nhấn nhầm. Tự động fallback sang tải trực tiếp trên trình duyệt không hỗ trợ.
 */
export async function saveFileWithPicker(
  fileName: string,
  url?: string,
  fallbackInfo?: string,
): Promise<void> {
  const cleanName = fileName.split(/[/\\]/).pop() || fileName;
  const win = window as WindowWithSavePicker;

  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({ suggestedName: cleanName });
      const blob = await resolveBlob(cleanName, url, fallbackInfo);
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch (error) {
      // Người dùng bấm Cancel trong hộp thoại Save As -> hủy êm, không tải xuống
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
    }
  }

  // Fallback cho Firefox / Safari
  if (url) {
    const link = document.createElement('a');
    link.href = url;
    link.download = cleanName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }

  const blob = await resolveBlob(cleanName, undefined, fallbackInfo);
  const tempUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = tempUrl;
  link.download = cleanName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(tempUrl), 1000);
}
