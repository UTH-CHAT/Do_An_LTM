import { AppApiError } from '@/services/api/errors';

import {
  fetchConversationMessages,
  syncConversationMessages,
  type ApiMessageItem,
  type ApiMessagePage,
} from './chatApi';
import { compareSeq } from './messageTimeline';

/**
 * Quản lý tải, phân trang lịch sử (`W3-IOS-02`) và đồng bộ tin nhắn bị lỡ sau reconnect (`W3-IOS-11`).
 * Đồng bộ cơ chế single-flight & catch-up từ `web/src/services/messageHistory.ts` (PR #77)
 * và API tăng dần `W3-BE-04` (`GET /conversations/{id}/messages/sync`, PR #112).
 */

export const HISTORY_PAGE_SIZE = 50;
export const MAX_CATCH_UP_PAGES = 5;

const AUTH_ERROR_CODES = new Set([
  'ACCESS_TOKEN_EXPIRED',
  'AUTH_TOKEN_INVALID',
  'SESSION_REVOKED',
  'SESSION_UNAVAILABLE',
]);

export interface RoomHistoryState {
  /** Đã tải xong trang đầu ít nhất một lần (chỉ khi này mới biết chắc phòng có trống hay không). */
  loaded: boolean;
  loading: boolean;
  loadingOlder: boolean;
  hasOlder: boolean;
  error: string | null;
}

export const INITIAL_HISTORY_STATE: RoomHistoryState = {
  loaded: false,
  loading: false,
  loadingOlder: false,
  hasOlder: false,
  error: null,
};

export interface MessageHistoryHandlers {
  /**
   * `startsOver`: giữa các tin này và phần cũ hơn đang giữ có thể còn thiếu tin.
   * Caller cần bỏ các tin cũ hơn mốc đầu tiên của `messages` trước khi gộp.
   */
  onMessages: (conversationId: string, messages: ApiMessageItem[], startsOver: boolean) => void;
  onState: (conversationId: string, state: RoomHistoryState) => void;
  onDenied: (conversationId: string) => void;
  onAuthRequired: () => void;
}

export interface CreateMessageHistoryManagerOptions {
  getAccessToken: () => string | null;
  handlers: MessageHistoryHandlers;
  pageSize?: number;
  maxCatchUpPages?: number;
}

export interface MessageHistoryManager {
  ensureLoaded: (conversationId: string) => void;
  refresh: (conversationId?: string) => void;
  loadOlder: (conversationId: string) => void;
  retry: (conversationId: string) => void;
  stop: () => void;
}

interface RoomCursorState {
  id: string;
  loaded: boolean;
  busy: boolean;
  wantsLatest: boolean;
  wantsOlder: boolean;
  /** `seq` lớn nhất đã đồng bộ từ lịch sử. `'0'` nghĩa là chưa có tin lịch sử nào. */
  syncedSeq: string;
  /** Con trỏ đồng bộ tăng dần dùng cho `GET /conversations/{id}/messages/sync` (`W3-BE-04`). */
  resumeCursor: string | null;
  olderCursor: string | null;
  latestError: string | null;
  olderError: string | null;
}

type FailureKind = 'auth' | 'denied' | 'cursor-reset' | 'other';

function isCursorResetError(error: unknown): boolean {
  return (
    error instanceof AppApiError &&
    (error.code === 'CURSOR_RESET_REQUIRED' || error.status === 409)
  );
}

function classifyError(error: unknown, task: 'latest' | 'older'): FailureKind {
  if (!(error instanceof AppApiError)) return 'other';
  if (error.status === 401 || (error.code && AUTH_ERROR_CODES.has(error.code))) {
    return 'auth';
  }
  if (error.status === 403) {
    return 'denied';
  }
  if (task === 'older' && (error.code === 'CURSOR_RESET_REQUIRED' || error.status === 400)) {
    return 'cursor-reset';
  }
  return 'other';
}

export function createMessageHistoryManager({
  getAccessToken,
  handlers,
  pageSize = HISTORY_PAGE_SIZE,
  maxCatchUpPages = MAX_CATCH_UP_PAGES,
}: CreateMessageHistoryManagerOptions): MessageHistoryManager {
  let stopped = false;
  const effectivePageSize = Math.max(1, Math.min(100, Math.floor(pageSize)));
  const effectiveMaxCatchUpPages = Math.max(1, Math.floor(maxCatchUpPages));
  const rooms = new Map<string, RoomCursorState>();

  function getOrCreateRoom(conversationId: string): RoomCursorState {
    let room = rooms.get(conversationId);
    if (!room) {
      room = {
        id: conversationId,
        loaded: false,
        busy: false,
        wantsLatest: false,
        wantsOlder: false,
        syncedSeq: '0',
        resumeCursor: null,
        olderCursor: null,
        latestError: null,
        olderError: null,
      };
      rooms.set(conversationId, room);
    }
    return room;
  }

  function publish(room: RoomCursorState) {
    if (stopped) return;
    handlers.onState(room.id, {
      loaded: room.loaded,
      loading: !room.loaded && room.wantsLatest,
      loadingOlder: room.wantsOlder,
      hasOlder: room.olderCursor !== null,
      error: room.latestError ?? room.olderError,
    });
  }

  async function fetchPage(roomId: string, beforeCursor: string | null): Promise<ApiMessagePage> {
    const bearerToken = getAccessToken();
    if (!bearerToken) {
      throw new AppApiError({
        kind: 'http',
        status: 401,
        code: 'AUTH_TOKEN_INVALID',
        message: 'Phiên đăng nhập đã hết hiệu lực.',
      });
    }

    return fetchConversationMessages(roomId, {
      bearerToken,
      limit: effectivePageSize,
      beforeCursor,
    });
  }

  async function fetchSyncPage(roomId: string, afterCursor: string): Promise<ApiMessagePage> {
    const bearerToken = getAccessToken();
    if (!bearerToken) {
      throw new AppApiError({
        kind: 'http',
        status: 401,
        code: 'AUTH_TOKEN_INVALID',
        message: 'Phiên đăng nhập đã hết hiệu lực.',
      });
    }

    return syncConversationMessages(roomId, {
      bearerToken,
      afterCursor,
      limit: effectivePageSize,
    });
  }

  async function loadLatestFromHistory(room: RoomCursorState, forceStartsOver: boolean) {
    const messages: ApiMessageItem[] = [];
    let cursor: string | null = null;
    let firstPageResumeCursor: string | null = null;
    let startsOver = !room.loaded || forceStartsOver;

    for (let pages = 1; ; pages += 1) {
      const page = await fetchPage(room.id, cursor);
      if (stopped) return;

      if (pages === 1) {
        firstPageResumeCursor = page.resumeCursor ?? null;
      }

      messages.unshift(...page.items);
      cursor = page.nextCursor;

      const reachedKnown =
        page.items.length === 0 || compareSeq(page.items[0].seq, room.syncedSeq) <= 0;
      if (startsOver || !cursor || reachedKnown) {
        break;
      }

      if (pages === effectiveMaxCatchUpPages) {
        startsOver = true;
        break;
      }
    }

    if (startsOver) {
      room.loaded = true;
      room.olderCursor = cursor;
      room.olderError = null;
    }

    if (firstPageResumeCursor) {
      room.resumeCursor = firstPageResumeCursor;
    }

    const newest = messages[messages.length - 1];
    if (newest && compareSeq(newest.seq, room.syncedSeq) > 0) {
      room.syncedSeq = newest.seq;
    }

    handlers.onMessages(room.id, messages, startsOver && cursor !== null);
  }

  async function syncLatest(room: RoomCursorState) {
    const initialCursor = room.resumeCursor;
    if (!initialCursor) {
      await loadLatestFromHistory(room, false);
      return;
    }

    const messages: ApiMessageItem[] = [];
    let cursor: string = initialCursor;
    let nextResumeCursor: string | null = null;

    try {
      for (let pages = 1; ; pages += 1) {
        const page = await fetchSyncPage(room.id, cursor);
        if (stopped) return;

        messages.push(...page.items);

        if (!page.nextCursor) {
          nextResumeCursor = page.resumeCursor ?? null;
          break;
        }

        if (pages === effectiveMaxCatchUpPages) {
          // Lỡ quá nhiều trang tin: bỏ cursor sync và tải lại trang mới nhất từ /messages.
          room.resumeCursor = null;
          await loadLatestFromHistory(room, true);
          return;
        }

        cursor = page.nextCursor;
      }
    } catch (error) {
      if (stopped) return;
      if (isCursorResetError(error)) {
        room.resumeCursor = null;
        await loadLatestFromHistory(room, true);
        return;
      }
      throw error;
    }

    if (nextResumeCursor) {
      room.resumeCursor = nextResumeCursor;
    }

    const newest = messages[messages.length - 1];
    if (newest && compareSeq(newest.seq, room.syncedSeq) > 0) {
      room.syncedSeq = newest.seq;
    }

    if (messages.length > 0) {
      handlers.onMessages(room.id, messages, false);
    }
  }

  async function loadLatest(room: RoomCursorState) {
    if (room.loaded && room.resumeCursor !== null) {
      await syncLatest(room);
      return;
    }
    await loadLatestFromHistory(room, false);
  }

  async function loadOlder(room: RoomCursorState) {
    const page = await fetchPage(room.id, room.olderCursor);
    if (stopped) return;
    room.olderCursor = page.nextCursor;
    handlers.onMessages(room.id, page.items, false);
  }

  function handleFailure(room: RoomCursorState, task: 'latest' | 'older', error: unknown) {
    const kind = classifyError(error, task);
    if (kind === 'auth') {
      stopped = true;
      handlers.onAuthRequired();
      return;
    }

    if (kind === 'denied') {
      room.loaded = false;
      room.wantsOlder = false;
      room.syncedSeq = '0';
      room.resumeCursor = null;
      room.olderCursor = null;
      room.olderError = null;
      room.latestError = 'Bạn không có quyền xem tin nhắn của phòng này.';
      handlers.onDenied(room.id);
      return;
    }

    if (kind === 'cursor-reset') {
      room.olderCursor = null;
      room.olderError = 'Mốc phân trang cũ đã hết hạn. Nhấn Thử lại để tải lại tin nhắn.';
      return;
    }

    if (task === 'latest') {
      room.latestError = 'Không tải được lịch sử tin nhắn.';
    } else {
      room.olderError = 'Không tải được tin nhắn cũ hơn.';
    }
  }

  async function drain(room: RoomCursorState) {
    if (room.busy || stopped) return;
    room.busy = true;

    try {
      while (!stopped && (room.wantsLatest || room.wantsOlder)) {
        const task = room.wantsLatest ? 'latest' : 'older';
        if (task === 'latest') {
          room.latestError = null;
        } else {
          room.olderError = null;
        }
        publish(room);

        // Xóa cờ trước khi gọi: nếu refresh() tới giữa chừng sẽ bật lại cờ và chạy thêm một lượt.
        if (task === 'latest') {
          room.wantsLatest = false;
        }

        try {
          await (task === 'latest' ? loadLatest(room) : loadOlder(room));
        } catch (error) {
          if (stopped) return;
          handleFailure(room, task, error);
        }

        if (task === 'older') {
          room.wantsOlder = false;
        }

        if (!stopped) {
          publish(room);
        }
      }
    } finally {
      room.busy = false;
    }
  }

  function requestLatest(room: RoomCursorState) {
    if (stopped) return;
    room.wantsLatest = true;
    void drain(room);
  }

  function requestOlder(room: RoomCursorState) {
    if (stopped || !room.olderCursor || room.wantsOlder) return;
    room.wantsOlder = true;
    if (room.busy) {
      publish(room);
    } else {
      void drain(room);
    }
  }

  return {
    ensureLoaded(conversationId) {
      if (stopped) return;
      const room = getOrCreateRoom(conversationId);
      if (room.loaded || room.wantsLatest || room.busy) return;
      requestLatest(room);
    },
    refresh(conversationId) {
      if (stopped) return;
      if (conversationId !== undefined) {
        requestLatest(getOrCreateRoom(conversationId));
        return;
      }
      rooms.forEach((room) => requestLatest(room));
    },
    loadOlder(conversationId) {
      const room = rooms.get(conversationId);
      if (!room) return;
      requestOlder(room);
    },
    retry(conversationId) {
      if (stopped) return;
      const room = getOrCreateRoom(conversationId);
      if (room.latestError || (room.olderError && room.olderCursor === null)) {
        room.olderError = null;
        requestLatest(room);
      } else if (room.olderCursor !== null) {
        requestOlder(room);
      } else {
        requestLatest(room);
      }
    },
    stop() {
      stopped = true;
    },
  };
}
