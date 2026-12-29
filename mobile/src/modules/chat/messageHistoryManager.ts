import { AppApiError } from '@/services/api/errors';

import { fetchConversationMessages, type ApiMessageItem, type ApiMessagePage } from './chatApi';
import { compareSeq } from './messageTimeline';

/**
 * Quản lý tải và phân trang lịch sử tin nhắn theo từng phòng chat (W3-IOS-02).
 * Đồng bộ cơ chế single-flight & catch-up từ `web/src/services/messageHistory.ts` (PR #77).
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
  olderCursor: string | null;
  latestError: string | null;
  olderError: string | null;
}

type FailureKind = 'auth' | 'denied' | 'cursor-reset' | 'other';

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
}: CreateMessageHistoryManagerOptions): MessageHistoryManager {
  let stopped = false;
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
      limit: HISTORY_PAGE_SIZE,
      beforeCursor,
    });
  }

  async function loadLatest(room: RoomCursorState) {
    const messages: ApiMessageItem[] = [];
    let cursor: string | null = null;
    let startsOver = !room.loaded;

    for (let pages = 1; ; pages += 1) {
      const page = await fetchPage(room.id, cursor);
      if (stopped) return;

      messages.unshift(...page.items);
      cursor = page.nextCursor;

      const reachedKnown =
        page.items.length === 0 || compareSeq(page.items[0].seq, room.syncedSeq) <= 0;
      if (startsOver || !cursor || reachedKnown) {
        break;
      }

      if (pages === MAX_CATCH_UP_PAGES) {
        startsOver = true;
        break;
      }
    }

    if (startsOver) {
      room.loaded = true;
      room.olderCursor = cursor;
      room.olderError = null;
    }

    const newest = messages[messages.length - 1];
    if (newest && compareSeq(newest.seq, room.syncedSeq) > 0) {
      room.syncedSeq = newest.seq;
    }

    handlers.onMessages(room.id, messages, startsOver && cursor !== null);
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
