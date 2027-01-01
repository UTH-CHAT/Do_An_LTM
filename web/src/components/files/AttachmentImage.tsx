import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fetchAttachmentPreviewUrl } from '@/services/attachments';

interface AttachmentImageProps {
  attachmentId: string;
  alt: string;
  className?: string;
  /** Hủy khi rời trang chứa ảnh, không hủy khi chỉ đổi bộ lọc hoặc kiểu xem. */
  getSignal: () => AbortSignal;
  /** Hiện khi ảnh chưa tải xong hoặc tải lỗi. */
  fallback: ReactNode;
}

/**
 * Ảnh đính kèm cần token nên không đặt thẳng link vào `src`. Chỉ tải khi ảnh sắp vào màn hình,
 * vì backend chưa có ảnh thu nhỏ. Dùng `key` theo tệp nếu cùng một chỗ có thể đổi sang tệp khác.
 */
export function AttachmentImage({ attachmentId, alt, className, getSignal, fallback }: AttachmentImageProps) {
  const [url, setUrl] = useState<string | null>(null);
  const placeholderRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const placeholder = placeholderRef.current;
    if (!placeholder) return;
    let active = true;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      fetchAttachmentPreviewUrl(attachmentId, getSignal()).then(
        (next) => {
          if (active) setUrl(next);
        },
        () => {
          // Giữ hình thay thế; người dùng vẫn tải tệp xuống được.
        },
      );
    }, { rootMargin: '200px' });
    observer.observe(placeholder);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [attachmentId, getSignal]);

  if (url) return <img src={url} alt={alt} className={className} draggable={false} />;
  return <span ref={placeholderRef}>{fallback}</span>;
}
