import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '@/data/mockChat';
import { FilesAccessError, listFiles, type SharedFile } from '@/services/files';
import { SessionEndedError } from '@/services/session';

/** Id các tệp mà backend đã lưu thành tin nhắn. Tin đang gửi hoặc gửi lỗi chưa tính. */
export function getSentAttachmentIds(messages: readonly ChatMessage[]): string[] {
  return messages.flatMap((message) =>
    message.attachment?.attachmentId && (!message.mine || message.delivery?.state === 'sent')
      ? [message.attachment.attachmentId]
      : []);
}

interface SharedFilesOptions {
  /** `null` thì không gọi API (tài khoản demo, phòng mẫu). */
  accountId: string | null;
  /** Id phòng của backend, `null` để lấy mọi phòng. */
  conversationId: string | null;
  /** Tệp thấy trong các tin đã nhận. Có tệp chưa nằm trong danh sách thì tải lại. */
  sentAttachmentIds: readonly string[];
  /** Đổi giá trị này (vào hoặc rời phòng) thì tải lại. */
  roomsKey?: string;
}

interface SharedFilesState {
  /** `null` khi chưa tải xong lần nào. */
  files: SharedFile[] | null;
  error: string | null;
}

/**
 * Danh sách tệp từ backend, tự hủy request khi component bị gỡ.
 * Component dùng hook phải đặt `key` theo tài khoản và phòng, để không giữ lại tệp của nơi khác.
 */
export function useSharedFiles({
  accountId,
  conversationId,
  sentAttachmentIds,
  roomsKey = '',
}: SharedFilesOptions) {
  const [state, setState] = useState<SharedFilesState>({ files: null, error: null });
  const [version, setVersion] = useState(0);
  /** Tệp đã tải lại vì nó một lần. Tệp mà API không trả (ví dụ tin dạng cũ) không được gây lặp vô hạn. */
  const requestedIds = useRef(new Set<string>());

  const loadingRef = useRef(false);

  useEffect(() => {
    if (!accountId) return;
    const controller = new AbortController();
    loadingRef.current = true;
    listFiles(controller.signal, conversationId).then(
      (files) => {
        if (controller.signal.aborted) return;
        loadingRef.current = false;
        setState({ files, error: null });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        loadingRef.current = false;
        // Phiên kết thúc thì LoginPortalPage đã gỡ cả khung chat.
        if (error instanceof SessionEndedError) return;
        const message = error instanceof Error ? error.message : 'Không tải được danh sách tệp.';
        setState((current) => ({
          files: error instanceof FilesAccessError ? null : current.files,
          error: message,
        }));
      },
    );
    return () => controller.abort();
  }, [accountId, conversationId, roomsKey, version]);

  const { files } = state;
  useEffect(() => {
    // Đang tải thì để chạy xong: danh sách mới về sẽ chạy lại effect này và gộp các tệp tới trong lúc chờ.
    if (!files || loadingRef.current) return;
    const known = new Set(files.map((file) => file.id));
    const missing = sentAttachmentIds.filter((id) => !known.has(id) && !requestedIds.current.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => requestedIds.current.add(id));
    setVersion((current) => current + 1);
  }, [files, sentAttachmentIds]);

  const retry = useCallback(() => {
    setState((current) => ({ ...current, error: null }));
    setVersion((current) => current + 1);
  }, []);

  return { ...state, retry };
}
