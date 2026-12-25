import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, ConversationItem } from '@/data/mockChat';
import {
  describeSender,
  getRealtimeRooms,
  toRoomId,
  toServerId,
} from '@/data/realtimeRooms';
import type { AuthenticatedAccount } from '@/services/login';
import {
  createUuid,
  openRealtimeConnection,
  validateRealtimeText,
  type RealtimeConnection,
  type RealtimeStatus,
} from '@/services/realtime';

const ACK_TIMEOUT_MS = 10_000;
const NOT_READY_MESSAGE = 'Chưa kết nối được tới máy chủ. Tin nhắn chưa được gửi.';

type MessagesByRoom = Record<string, ChatMessage[]>;

function formatTime(value: string | Date): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function patchMessage(
  all: MessagesByRoom,
  messageId: string,
  patch: (message: ChatMessage) => ChatMessage,
): MessagesByRoom {
  for (const [roomId, messages] of Object.entries(all)) {
    if (messages.some((message) => message.id === messageId)) {
      return {
        ...all,
        [roomId]: messages.map((message) => (message.id === messageId ? patch(message) : message)),
      };
    }
  }
  return all;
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

  const connectionRef = useRef<RealtimeConnection | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  /** Mọi messageId đã thấy, để gộp tin trùng. */
  const seenIdsRef = useRef(new Set<string>());
  /** requestId của lần gửi mới nhất theo messageId, để ERROR của lần gửi cũ không ghi đè. */
  const lastRequestRef = useRef(new Map<string, string>());
  const ackTimersRef = useRef(new Map<string, number>());

  const settle = useCallback((messageId: string) => {
    window.clearTimeout(ackTimersRef.current.get(messageId));
    ackTimersRef.current.delete(messageId);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const roomIds = new Set(baseRooms.map((room) => room.id));
    const ackTimers = ackTimersRef.current;

    const connection = openRealtimeConnection({
      onStatus: setStatus,
      onAck(messageId, conversationId) {
        const roomId = toRoomId(conversationId);
        settle(messageId);
        lastRequestRef.current.delete(messageId);
        setMessagesByRoom((all) =>
          patchMessage(all, messageId, (message) =>
            message.mine && message.conversationId === roomId
              ? { ...message, delivery: { state: 'sent' } }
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
        if (!roomIds.has(roomId) || seenIdsRef.current.has(incoming.messageId)) return;
        seenIdsRef.current.add(incoming.messageId);
        const mine = incoming.senderId === account.id;
        const message: ChatMessage = {
          id: incoming.messageId,
          conversationId: roomId,
          mine,
          ...(mine
            ? { delivery: { state: 'sent' as const } }
            : describeSender(account, incoming.conversationId, incoming.senderId)),
          time: formatTime(incoming.sentAt),
          text: incoming.text,
        };
        setMessagesByRoom((all) => ({ ...all, [roomId]: [...(all[roomId] ?? []), message] }));
        if (!mine && selectedIdRef.current !== roomId) {
          setUnread((all) => ({ ...all, [roomId]: (all[roomId] ?? 0) + 1 }));
        }
      },
    });
    connectionRef.current = connection;

    return () => {
      connection.stop();
      connectionRef.current = null;
      ackTimers.forEach((timer) => window.clearTimeout(timer));
      ackTimers.clear();
    };
  }, [account, baseRooms, enabled, settle]);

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
    seenIdsRef.current.add(messageId);
    const message: ChatMessage = {
      id: messageId,
      conversationId: roomId,
      mine: true,
      time: formatTime(new Date()),
      text,
      delivery: { state: 'sending' },
    };
    setMessagesByRoom((all) => ({ ...all, [roomId]: [...(all[roomId] ?? []), message] }));
    return null;
  }

  function retry(roomId: string, messageId: string) {
    const message = messagesByRoom[roomId]?.find((item) => item.id === messageId);
    if (message?.delivery?.state !== 'failed' || !message.delivery.retryable) return;
    if (ackTimersRef.current.has(messageId) || !transmit(messageId, roomId, message.text)) return;
    setMessagesByRoom((all) =>
      patchMessage(all, messageId, (item) => ({ ...item, delivery: { state: 'sending' } })),
    );
  }

  function select(roomId: string | null) {
    selectedIdRef.current = roomId;
    setSelectedId(roomId);
    if (roomId) setUnread((all) => ({ ...all, [roomId]: 0 }));
  }

  function setDraft(roomId: string, value: string) {
    setDrafts((all) => ({ ...all, [roomId]: value }));
  }

  const rooms = useMemo<ConversationItem[]>(
    () =>
      baseRooms.map((room) => {
        const messages = messagesByRoom[room.id] ?? [];
        const last = messages[messages.length - 1];
        return {
          ...room,
          unread: unread[room.id] || undefined,
          ...(last && {
            preview: `${last.mine ? 'Bạn' : last.senderName}: ${last.text}`,
            time: last.time,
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
    drafts,
    select,
    setDraft,
    send,
    retry,
    reconnect: () => connectionRef.current?.reconnect(),
  };
}
