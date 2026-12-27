import { compareSeq } from '@/lib/messageTimeline';
import { getAccessToken } from './login';

/** Đọc tin cũ qua `GET /api/v1/conversations/{conversationId}/messages` (docs/contracts/openapi.yaml). */

const PAGE_SIZE = 50;
const REQUEST_TIMEOUT_MS = 15_000;
/** Số trang tối đa cho một lần bù tin. Lỡ nhiều hơn thì bắt đầu lại từ các tin mới nhất. */
const MAX_CATCH_UP_PAGES = 5;
const SEQ_PATTERN = /^[1-9][0-9]{0,18}$/;

export interface HistoryMessage {
  messageId: string;
  conversationId: string;
  senderId: string;
  /** Số thứ tự do backend cấp theo phòng. Giữ dạng chuỗi vì có thể lớn hơn số an toàn của JS. */
  seq: string;
  text: string;
  sentAt: string;
}

interface HistoryPage {
  /** Sắp theo seq tăng dần. */
  items: HistoryMessage[];
  nextCursor: string | null;
}

export interface RoomHistoryState {
  /** Đã tải xong trang đầu ít nhất một lần. Chỉ khi đó mới biết phòng có trống hay không. */
  loaded: boolean;
  loading: boolean;
  loadingOlder: boolean;
  hasOlder: boolean;
  error: string | null;
}

export const INITIAL_HISTORY_STATE: RoomHistoryState = {
  loaded: false,
  loading: true,
  loadingOlder: false,
  hasOlder: false,
  error: null,
};

interface HistoryHandlers {
  /**
   * `startsOver`: giữa các tin này và phần cũ hơn đang giữ có thể còn thiếu tin. Phải bỏ phần cũ hơn đó,
   * kéo lên sẽ tải lại từ đúng chỗ.
   */
  onMessages: (conversationId: string, messages: HistoryMessage[], startsOver: boolean) => void;
  onState: (conversationId: string, state: RoomHistoryState) => void;
  /** Tài khoản không còn quyền đọc phòng: phải bỏ các tin đang hiện của phòng đó. */
  onDenied: (conversationId: string) => void;
  onAuthRequired: () => void;
}

export interface MessageHistory {
  /**
   * Lấy các tin mới hơn phần đã có, của một phòng hoặc mọi phòng. Gọi mỗi khi socket sẵn sàng để bù tin
   * tới lúc chưa subscribe.
   */
  refresh: (conversationId?: string) => void;
  loadOlder: (conversationId: string) => void;
  retry: (conversationId: string) => void;
  stop: () => void;
}

class HistoryError extends Error {
  readonly kind: 'auth' | 'denied' | 'other';

  constructor(kind: 'auth' | 'denied' | 'other') {
    super(kind);
    this.kind = kind;
  }
}

function isHistoryMessage(value: unknown, conversationId: string): value is HistoryMessage {
  if (value === null || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.messageId === 'string' &&
    item.conversationId === conversationId &&
    typeof item.senderId === 'string' &&
    typeof item.seq === 'string' &&
    SEQ_PATTERN.test(item.seq) &&
    typeof item.text === 'string' &&
    typeof item.sentAt === 'string'
  );
}

async function fetchPage(
  conversationId: string,
  beforeCursor: string | null,
  stopSignal: AbortSignal,
): Promise<HistoryPage> {
  const token = getAccessToken();
  if (!token) throw new HistoryError('auth');

  const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (beforeCursor) query.set('beforeCursor', beforeCursor);

  const request = new AbortController();
  const abort = () => request.abort();
  const timer = window.setTimeout(abort, REQUEST_TIMEOUT_MS);
  stopSignal.addEventListener('abort', abort);
  try {
    const response = await fetch(
      `/api/v1/conversations/${encodeURIComponent(conversationId)}/messages?${query}`,
      { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: request.signal },
    );
    if (response.status === 401) throw new HistoryError('auth');
    if (response.status === 403) throw new HistoryError('denied');
    if (!response.ok) throw new HistoryError('other');

    const page = (await response.json()) as { items?: unknown; nextCursor?: unknown } | null;
    const items: unknown = page?.items;
    const nextCursor = page?.nextCursor;
    if (
      !Array.isArray(items) ||
      !items.every((item) => isHistoryMessage(item, conversationId)) ||
      (nextCursor !== null && typeof nextCursor !== 'string')
    ) {
      throw new HistoryError('other');
    }
    return { items, nextCursor };
  } finally {
    window.clearTimeout(timer);
    stopSignal.removeEventListener('abort', abort);
  }
}

interface Room {
  id: string;
  loaded: boolean;
  /** Mỗi phòng chỉ có một request cùng lúc. Việc tới trong lúc bận thì xếp hàng, không gọi chồng. */
  busy: boolean;
  wantsLatest: boolean;
  wantsOlder: boolean;
  /** seq lớn nhất đã đồng bộ từ lịch sử. '0' là phòng đã tải xong nhưng trống. */
  syncedSeq: string;
  /** Cursor của trang cũ nhất đang giữ. null là hết tin cũ hoặc chưa tải trang đầu. */
  olderCursor: string | null;
  latestError: string | null;
  olderError: string | null;
}

export function openMessageHistory(
  conversationIds: string[],
  handlers: HistoryHandlers,
): MessageHistory {
  const stopper = new AbortController();
  const { signal } = stopper;
  const rooms = new Map<string, Room>(
    conversationIds.map((id) => [
      id,
      {
        id,
        loaded: false,
        busy: false,
        wantsLatest: false,
        wantsOlder: false,
        syncedSeq: '0',
        olderCursor: null,
        latestError: null,
        olderError: null,
      },
    ]),
  );

  function publish(room: Room) {
    handlers.onState(room.id, {
      loaded: room.loaded,
      loading: !room.loaded && room.wantsLatest,
      loadingOlder: room.wantsOlder,
      hasOlder: room.olderCursor !== null,
      error: room.latestError ?? room.olderError,
    });
  }

  async function loadLatest(room: Room) {
    const messages: HistoryMessage[] = [];
    let cursor: string | null = null;
    let startsOver = !room.loaded;
    // Lần đầu chỉ cần một trang. Các lần sau đi lùi tới khi chạm phần đã có, hết tin hoặc đủ số trang,
    // rồi mới gộp một lần: nếu gộp từng trang mà lỗi giữa chừng thì danh sách sẽ thủng một đoạn.
    for (let pages = 1; ; pages += 1) {
      const page: HistoryPage = await fetchPage(room.id, cursor, signal);
      if (signal.aborted) return;
      messages.unshift(...page.items);
      cursor = page.nextCursor;
      const reachedKnown =
        page.items.length === 0 || compareSeq(page.items[0].seq, room.syncedSeq) <= 0;
      if (startsOver || !cursor || reachedKnown) break;
      if (pages === MAX_CATCH_UP_PAGES) {
        startsOver = true;
        break;
      }
    }
    if (startsOver) {
      room.loaded = true;
      room.olderCursor = cursor;
    }
    const newest = messages[messages.length - 1];
    if (newest && compareSeq(newest.seq, room.syncedSeq) > 0) room.syncedSeq = newest.seq;
    handlers.onMessages(room.id, messages, startsOver && cursor !== null);
  }

  async function loadOlder(room: Room) {
    const page = await fetchPage(room.id, room.olderCursor, signal);
    if (signal.aborted) return;
    room.olderCursor = page.nextCursor;
    handlers.onMessages(room.id, page.items, false);
  }

  function fail(room: Room, task: 'latest' | 'older', error: unknown) {
    const kind = error instanceof HistoryError ? error.kind : 'other';
    if (kind === 'auth') {
      stopper.abort();
      handlers.onAuthRequired();
    } else if (kind === 'denied') {
      Object.assign(room, { loaded: false, wantsOlder: false, syncedSeq: '0', olderCursor: null });
      room.olderError = null;
      room.latestError = 'Bạn không có quyền xem tin nhắn của phòng này.';
      handlers.onDenied(room.id);
    } else if (task === 'latest') {
      room.latestError = 'Không tải được tin nhắn.';
    } else {
      room.olderError = 'Không tải được tin nhắn cũ hơn.';
    }
  }

  async function drain(room: Room) {
    if (room.busy) return;
    room.busy = true;
    while (!signal.aborted && (room.wantsLatest || room.wantsOlder)) {
      const task = room.wantsLatest ? 'latest' : 'older';
      if (task === 'latest') room.latestError = null;
      else room.olderError = null;
      publish(room);
      // Xóa cờ trước khi gọi: refresh() tới trong lúc đang tải sẽ bật lại cờ và được chạy thêm một lượt.
      if (task === 'latest') room.wantsLatest = false;
      try {
        await (task === 'latest' ? loadLatest(room) : loadOlder(room));
      } catch (error) {
        if (signal.aborted) return;
        fail(room, task, error);
      }
      if (task === 'older') room.wantsOlder = false;
      if (!signal.aborted) publish(room);
    }
    room.busy = false;
  }

  function requestLatest(room: Room) {
    room.wantsLatest = true;
    void drain(room);
  }

  function requestOlder(room: Room) {
    if (signal.aborted || !room.olderCursor || room.wantsOlder) return;
    room.wantsOlder = true;
    if (room.busy) publish(room);
    else void drain(room);
  }

  rooms.forEach(requestLatest);

  return {
    refresh(conversationId) {
      rooms.forEach((room) => {
        if (conversationId === undefined || room.id === conversationId) requestLatest(room);
      });
    },
    loadOlder(conversationId) {
      const room = rooms.get(conversationId);
      if (room) requestOlder(room);
    },
    retry(conversationId) {
      const room = rooms.get(conversationId);
      if (!room) return;
      if (room.latestError) requestLatest(room);
      else requestOlder(room);
    },
    stop: () => stopper.abort(),
  };
}
