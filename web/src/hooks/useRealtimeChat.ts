import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, ConversationItem } from '@/data/mockChat';
import {
  describeSender,
  getRealtimeRooms,
  toRoomId,
  toServerId,
} from '@/data/realtimeRooms';
import {
  dropOlderThan,
  formatListTime,
  formatTime,
  mergeMessages,
  sortTimeline,
} from '@/lib/messageTimeline';
import type { AuthenticatedAccount } from '@/services/login';
import {
  openMessageHistory,
  type MessageHistory,
  type RoomHistoryState,
} from '@/services/messageHistory';
import {
  createUuid,
  openRealtimeConnection,
  validateRealtimeText,
  type IncomingMessage,
  type RealtimeConnection,
  type RealtimeStatus,
} from '@/services/realtime';

const ACK_TIMEOUT_MS = 10_000;
const NOT_READY_MESSAGE = 'Chưa kết nối được tới máy chủ. Tin nhắn chưa được gửi.';
const DEFAULT_PAGE_TITLE = 'Trò chuyện | UTH CHAT';

function isChatRoomVisible(selectedRoomId: string | null, roomId: string): boolean {
  if (selectedRoomId !== roomId) return false;
  const app = document.querySelector<HTMLElement>('main.app[data-active-tab]');
  if (!app) return true;
  return app.dataset.activeTab === 'chat' && app.dataset.chatView !== 'list';
}

type MessagesByRoom = Record<string, ChatMessage[]>;

function patchMessage(
  all: MessagesByRoom,
  messageId: string,
  patch: (message: ChatMessage) => ChatMessage,
): MessagesByRoom {
  for (const [roomId, messages] of Object.entries(all)) {
    if (messages.some((message) => message.id === messageId)) {
      return {
        ...all,
        [roomId]: sortTimeline(
          messages.map((message) => (message.id === messageId ? patch(message) : message)),
        ),
      };
    }
  }
  return all;
}

/** Tin server đã lưu, đến từ lịch sử (có seq) hoặc từ realtime (không có seq). */
function toStoredMessage(
  account: AuthenticatedAccount,
  stored: IncomingMessage & { seq?: string },
): ChatMessage {
  const mine = stored.senderId === account.id;
  return {
    id: stored.messageId,
    conversationId: toRoomId(stored.conversationId),
    mine,
    ...(mine
      ? { delivery: { state: 'sent' as const } }
      : describeSender(account, stored.conversationId, stored.senderId)),
    time: formatTime(stored.sentAt),
    sentAt: stored.sentAt,
    text: stored.text,
    seq: stored.seq,
  };
}

/**
 * Tin nhắn thật của tài khoản đang đăng nhập. Mọi thứ ở đây CHỈ nằm trong bộ nhớ của component:
 * không ghi localStorage, để hai tài khoản mở chung trình duyệt không thấy tin của nhau.
 */
export function useRealtimeChat(account: AuthenticatedAccount) {
  const baseRooms = useMemo(() => getRealtimeRooms(account), [account]);
  const enabled = baseRooms.length > 0;

  const [status, setStatus] = useState<RealtimeStatus>('connecting');
  const [messagesByRoom, setMessagesByRoom] = useState<MessagesByRoom>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [historyByRoom, setHistoryByRoom] = useState<Record<string, RoomHistoryState>>({});

  const connectionRef = useRef<RealtimeConnection | null>(null);
  const historyRef = useRef<MessageHistory | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const baseTitleRef = useRef<string | null>(null);
  /** Mọi messageId đã nhận qua realtime, để không đếm chưa đọc hai lần. Tin từ lịch sử không tính. */
  const seenIdsRef = useRef(new Set<string>());
  /** requestId của lần gửi mới nhất theo messageId, để ERROR của lần gửi cũ không ghi đè. */
  const lastRequestRef = useRef(new Map<string, string>());
  const ackTimersRef = useRef(new Map<string, number>());

  const settle = useCallback((messageId: string) => {
    window.clearTimeout(ackTimersRef.current.get(messageId));
    ackTimersRef.current.delete(messageId);
  }, []);

  /** Server đã lưu tin: bỏ hẹn giờ và requestId để ERROR hoặc hết giờ tới muộn không báo lỗi nhầm. */
  const confirmStored = useCallback(
    (messageId: string) => {
      settle(messageId);
      lastRequestRef.current.delete(messageId);
    },
    [settle],
  );

  useEffect(() => {
    if (!enabled) return;
    const roomIds = new Set(baseRooms.map((room) => room.id));
    const ackTimers = ackTimersRef.current;
    /** Phòng vừa bị từ chối quyền đọc. Bỏ qua tin tới muộn cho đến khi đọc lại được lịch sử. */
    const deniedRoomIds = new Set<string>();

    const history = openMessageHistory(
      baseRooms.map((room) => toServerId(room.id)),
      {
        onMessages(conversationId, items, startsOver) {
          const roomId = toRoomId(conversationId);
          items.forEach((item) => confirmStored(item.messageId));
          const messages = items.map((item) => toStoredMessage(account, item));
          setMessagesByRoom((all) => {
            const known = all[roomId] ?? [];
            const kept = startsOver && messages[0] ? dropOlderThan(known, messages[0]) : known;
            return { ...all, [roomId]: mergeMessages(kept, messages) };
          });
          // Có quyền trở lại: đọc thêm một lượt để bù tin đã bỏ qua trong lúc chờ kết quả này.
          if (deniedRoomIds.delete(roomId)) history.refresh(conversationId);
        },
        onState(conversationId, state) {
          setHistoryByRoom((all) => ({ ...all, [toRoomId(conversationId)]: state }));
        },
        onDenied(conversationId) {
          const roomId = toRoomId(conversationId);
          deniedRoomIds.add(roomId);
          setMessagesByRoom((all) => ({ ...all, [roomId]: [] }));
          setUnread((all) => ({ ...all, [roomId]: 0 }));
        },
        // LoginPortalPage nhận cùng sự kiện này từ session.ts và gỡ cả khung chat.
        onAuthRequired: () => connection.stop(),
      },
    );
    historyRef.current = history;

    const connection = openRealtimeConnection({
      onStatus(next) {
        setStatus(next);
        // Tin lưu sau lúc đọc lịch sử nhưng trước lúc subscribe không có ở cả hai nguồn, nên đọc lại.
        if (next === 'ready') history.refresh();
      },
      onAck(messageId, conversationId, storedAt) {
        const roomId = toRoomId(conversationId);
        confirmStored(messageId);
        setMessagesByRoom((all) =>
          patchMessage(all, messageId, (message) =>
            message.mine && message.conversationId === roomId
              ? {
                  ...message,
                  ...(storedAt && { sentAt: storedAt, time: formatTime(storedAt) }),
                  delivery: { state: 'sent' },
                }
              : message,
          ),
        );
      },
      onError(error) {
        const entry = [...lastRequestRef.current].find(([, id]) => id === error.requestId);
        if (!entry) return;
        const [messageId] = entry;
        settle(messageId);
        setMessagesByRoom((all) =>
          patchMessage(all, messageId, (message) => ({
            ...message,
            delivery: { state: 'failed', reason: error.message, retryable: error.retryable },
          })),
        );
      },
      onMessage(incoming) {
        const roomId = toRoomId(incoming.conversationId);
        if (!roomIds.has(roomId) || deniedRoomIds.has(roomId)) return;
        if (seenIdsRef.current.has(incoming.messageId)) return;
        seenIdsRef.current.add(incoming.messageId);
        confirmStored(incoming.messageId);
        const message = toStoredMessage(account, incoming);
        setMessagesByRoom((all) => ({
          ...all,
          [roomId]: mergeMessages(all[roomId] ?? [], [message]),
        }));
        if (!message.mine && !isChatRoomVisible(selectedIdRef.current, roomId)) {
          setUnread((all) => ({ ...all, [roomId]: (all[roomId] ?? 0) + 1 }));
        }
      },
    });
    connectionRef.current = connection;

    return () => {
      history.stop();
      historyRef.current = null;
      connection.stop();
      connectionRef.current = null;
      ackTimers.forEach((timer) => window.clearTimeout(timer));
      ackTimers.clear();
    };
  }, [account, baseRooms, confirmStored, enabled, settle]);

  /** Gửi một lần với requestId mới. Trả về false nếu kết nối chưa sẵn sàng. */
  function transmit(messageId: string, roomId: string, text: string): boolean {
    const requestId = createUuid();
    const sent = connectionRef.current?.send({
      requestId,
      messageId,
      conversationId: toServerId(roomId),
      text,
    });
    if (!sent) return false;

    lastRequestRef.current.set(messageId, requestId);
    settle(messageId);
    // Mất kết nối cũng không gửi lại ngầm: hết giờ thì báo lỗi và để người dùng tự bấm "Thử lại".
    ackTimersRef.current.set(
      messageId,
      window.setTimeout(() => {
        ackTimersRef.current.delete(messageId);
        setMessagesByRoom((all) =>
          patchMessage(all, messageId, (message) =>
            message.delivery?.state === 'sending'
              ? {
                  ...message,
                  delivery: {
                    state: 'failed',
                    reason: 'Máy chủ chưa xác nhận tin nhắn.',
                    retryable: true,
                  },
                }
              : message,
          ),
        );
      }, ACK_TIMEOUT_MS),
    );
    return true;
  }

  /** Trả về lý do nếu không gửi được; khi đó nháp phải được giữ nguyên. */
  function send(roomId: string, text: string): string | null {
    const invalid = validateRealtimeText(text);
    if (invalid) return invalid;
    const messageId = createUuid();
    if (!transmit(messageId, roomId, text)) return NOT_READY_MESSAGE;
    const sentAt = new Date().toISOString();
    const message: ChatMessage = {
      id: messageId,
      conversationId: roomId,
      mine: true,
      time: formatTime(sentAt),
      sentAt,
      text,
      delivery: { state: 'sending' },
    };
    setMessagesByRoom((all) => ({ ...all, [roomId]: mergeMessages(all[roomId] ?? [], [message]) }));
    return null;
  }

  function retry(roomId: string, messageId: string) {
    const message = messagesByRoom[roomId]?.find((item) => item.id === messageId);
    if (message?.delivery?.state !== 'failed' || !message.delivery.retryable) return;
    if (ackTimersRef.current.has(messageId) || !transmit(messageId, roomId, message.text)) return;
    setMessagesByRoom((all) =>
      patchMessage(all, messageId, (item) =>
        item.delivery?.state === 'failed' ? { ...item, delivery: { state: 'sending' } } : item,
      ),
    );
  }

  function select(roomId: string | null) {
    selectedIdRef.current = roomId;
    setSelectedId(roomId);
    if (roomId) setUnread((all) => ({ ...all, [roomId]: 0 }));
  }

  const loadOlder = useCallback(
    (roomId: string) => historyRef.current?.loadOlder(toServerId(roomId)),
    [],
  );

  function setDraft(roomId: string, value: string) {
    setDrafts((all) => ({ ...all, [roomId]: value }));
  }

  useEffect(() => {
    const app = document.querySelector<HTMLElement>('main.app[data-active-tab]');
    if (!app) return;

    const clearVisibleUnread = () => {
      const currentRoomId = selectedIdRef.current;
      if (currentRoomId && isChatRoomVisible(currentRoomId, currentRoomId)) {
        setUnread((all) => (all[currentRoomId] ? { ...all, [currentRoomId]: 0 } : all));
      }
    };

    const observer = new MutationObserver(clearVisibleUnread);
    observer.observe(app, {
      attributes: true,
      attributeFilter: ['data-active-tab', 'data-chat-view'],
    });
    return () => observer.disconnect();
  }, []);

  const totalUnread = useMemo(
    () => Object.values(unread).reduce((sum, count) => sum + count, 0),
    [unread],
  );

  useEffect(() => {
    if (baseTitleRef.current === null) {
      baseTitleRef.current = document.title.replace(/^\(\d+\)\s*/, '') || DEFAULT_PAGE_TITLE;
    }
    const baseTitle = baseTitleRef.current;
    document.title = totalUnread > 0 ? `(${totalUnread}) UTH CHAT` : baseTitle;
    return () => {
      document.title = baseTitle;
    };
  }, [totalUnread]);

  const rooms = useMemo<ConversationItem[]>(
    () =>
      baseRooms.map((room) => {
        const messages = messagesByRoom[room.id] ?? [];
        // Tin gửi lỗi luôn nằm cuối, không để nó che tin mới nhất đã gửi được.
        const last =
          messages.filter((message) => message.delivery?.state !== 'failed').pop() ??
          messages[messages.length - 1];
        return {
          ...room,
          unread: unread[room.id] || undefined,
          ...(last && {
            preview: `${last.mine ? 'Bạn' : last.senderName}: ${last.text}`,
            time: last.sentAt ? formatListTime(last.sentAt) : last.time,
          }),
        };
      }),
    [baseRooms, messagesByRoom, unread],
  );

  return {
    status,
    rooms,
    selectedRoom: rooms.find((room) => room.id === selectedId) ?? null,
    messagesByRoom,
    historyByRoom,
    drafts,
    select,
    loadOlder,
    retryHistory: (roomId: string) => historyRef.current?.retry(toServerId(roomId)),
    setDraft,
    send,
    retry,
    reconnect: () => connectionRef.current?.reconnect(),
  };
}
