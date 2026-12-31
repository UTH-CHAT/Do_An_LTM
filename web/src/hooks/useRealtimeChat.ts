import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AttachmentItem, ChatMessage, ConversationItem } from '@/data/mockChat';
import {
  describeSender,
  getRealtimeRooms,
  toRoomId,
  toServerId,
} from '@/data/realtimeRooms';
import {
  compareSeq,
  dropOlderThan,
  formatListTime,
  formatTime,
  mergeMessages,
  sortTimeline,
} from '@/lib/messageTimeline';
import {
  encodeAttachmentMessage,
  parseAttachmentMessage,
} from '@/services/attachments';
import { fetchConversationReadStates } from '@/services/conversations';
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
  const parsed = parseAttachmentMessage(stored.text);
  return {
    id: stored.messageId,
    conversationId: toRoomId(stored.conversationId),
    mine,
    ...(mine
      ? { delivery: { state: 'sent' as const } }
      : describeSender(account, stored.conversationId, stored.senderId)),
    time: formatTime(stored.sentAt),
    sentAt: stored.sentAt,
    text: parsed.text,
    ...(parsed.attachment ? { attachment: parsed.attachment } : {}),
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
  const chatVisibleRef = useRef(true);
  const messagesByRoomRef = useRef<MessagesByRoom>({});
  /** Mốc `lastReadSeq` lớn nhất của thành viên khác theo phòng, để F5 vẫn hiện "Đã xem". */
  const peerReadSeqRef = useRef<Record<string, string>>({});
  /** `messageId` mới nhất đã gửi biên nhận READ theo phòng, tránh gửi trùng. */
  const lastSentReceiptRef = useRef(new Map<string, string>());
  /** Mọi messageId đã nhận qua realtime, để không đếm chưa đọc hai lần. Tin từ lịch sử không tính. */
  const seenIdsRef = useRef(new Set<string>());
  /** requestId của lần gửi mới nhất theo messageId, để ERROR của lần gửi cũ không ghi đè. */
  const lastRequestRef = useRef(new Map<string, string>());
  const ackTimersRef = useRef(new Map<string, number>());

  useEffect(() => {
    messagesByRoomRef.current = messagesByRoom;
  }, [messagesByRoom]);

  const applyPeerReadSeq = useCallback((roomId: string, messages: ChatMessage[]): ChatMessage[] => {
    const peerSeq = peerReadSeqRef.current[roomId];
    if (!peerSeq || peerSeq === '0') return messages;
    let changed = false;
    const next = messages.map((message) => {
      if (message.mine && !message.seen && message.seq && compareSeq(message.seq, peerSeq) <= 0) {
        changed = true;
        return { ...message, seen: true };
      }
      return message;
    });
    return changed ? next : messages;
  }, []);

  const markRoomRead = useCallback((roomId: string, list?: ChatMessage[]) => {
    if (!chatVisibleRef.current || selectedIdRef.current !== roomId) return;
    const messages = list ?? messagesByRoomRef.current[roomId] ?? [];
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const candidate = messages[i];
      if (!candidate.mine) {
        if (lastSentReceiptRef.current.get(roomId) === candidate.id) return;
        const sent = connectionRef.current?.sendReadReceipt(toServerId(roomId), candidate.id);
        if (sent) lastSentReceiptRef.current.set(roomId, candidate.id);
        return;
      }
    }
  }, []);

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
    const readStateAbort = new AbortController();

    async function hydrateReadStates() {
      const states = await fetchConversationReadStates(readStateAbort.signal);
      if (!states || readStateAbort.signal.aborted) return;

      const unreadUpdates: Record<string, number> = {};
      for (const state of states) {
        const roomId = toRoomId(state.conversationId);
        if (!roomIds.has(roomId) || deniedRoomIds.has(roomId)) continue;
        if (!(chatVisibleRef.current && selectedIdRef.current === roomId)) {
          unreadUpdates[roomId] = state.unreadCount;
        }
        let maxPeerSeq = peerReadSeqRef.current[roomId] ?? '0';
        for (const [memberId, seq] of Object.entries(state.memberReadSeq)) {
          if (memberId !== account.id && compareSeq(seq, maxPeerSeq) > 0) {
            maxPeerSeq = seq;
          }
        }
        peerReadSeqRef.current[roomId] = maxPeerSeq;
      }

      if (Object.keys(unreadUpdates).length > 0) {
        setUnread((all) => ({ ...all, ...unreadUpdates }));
      }
      setMessagesByRoom((all) => {
        let anyChanged = false;
        const next: MessagesByRoom = {};
        for (const [roomId, list] of Object.entries(all)) {
          const patched = applyPeerReadSeq(roomId, list);
          if (patched !== list) anyChanged = true;
          next[roomId] = patched;
        }
        return anyChanged ? next : all;
      });
    }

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
            const merged = applyPeerReadSeq(roomId, mergeMessages(kept, messages));
            return { ...all, [roomId]: merged };
          });
          if (chatVisibleRef.current && selectedIdRef.current === roomId) {
            markRoomRead(roomId, messages);
          }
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
        if (next === 'ready') {
          history.refresh();
          void hydrateReadStates();
          if (chatVisibleRef.current && selectedIdRef.current) {
            markRoomRead(selectedIdRef.current);
          }
        }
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
        if (!message.mine) {
          if (chatVisibleRef.current && selectedIdRef.current === roomId) {
            markRoomRead(roomId, [message]);
          } else {
            setUnread((all) => ({ ...all, [roomId]: (all[roomId] ?? 0) + 1 }));
          }
        }
      },
      onReceipt(receipt) {
        const roomId = toRoomId(receipt.conversationId);
        if (!roomIds.has(roomId) || deniedRoomIds.has(roomId)) return;
        if (receipt.userId === account.id) {
          setUnread((all) => (all[roomId] ? { ...all, [roomId]: 0 } : all));
          return;
        }
        setMessagesByRoom((all) => {
          const list = all[roomId];
          if (!list || list.length === 0) return all;
          const targetIndex = list.findIndex((item) => item.id === receipt.messageId);
          const targetSeq = targetIndex >= 0 ? list[targetIndex].seq : undefined;
          if (targetSeq) {
            const currentPeerSeq = peerReadSeqRef.current[roomId] ?? '0';
            if (compareSeq(targetSeq, currentPeerSeq) > 0) {
              peerReadSeqRef.current[roomId] = targetSeq;
            }
          }
          if (targetIndex < 0) return all;
          let changed = false;
          const next = list.map((item, idx) => {
            if (item.mine && !item.seen && idx <= targetIndex) {
              changed = true;
              return { ...item, seen: true };
            }
            return item;
          });
          return changed ? { ...all, [roomId]: next } : all;
        });
      },
    });
    connectionRef.current = connection;

    return () => {
      readStateAbort.abort();
      history.stop();
      historyRef.current = null;
      connection.stop();
      connectionRef.current = null;
      ackTimers.forEach((timer) => window.clearTimeout(timer));
      ackTimers.clear();
    };
  }, [account, applyPeerReadSeq, baseRooms, confirmStored, enabled, markRoomRead, settle]);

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
  function send(roomId: string, text: string, attachment?: AttachmentItem): string | null {
    const wireText = attachment?.attachmentId
      ? encodeAttachmentMessage(text, {
          id: attachment.attachmentId,
          fileName: attachment.fileName,
          contentType: attachment.file?.type || 'application/octet-stream',
          size: attachment.file?.size ?? 0,
        })
      : text;
    const invalid = validateRealtimeText(wireText);
    if (invalid) return invalid;
    const messageId = createUuid();
    if (!transmit(messageId, roomId, wireText)) return NOT_READY_MESSAGE;
    const sentAt = new Date().toISOString();
    const message: ChatMessage = {
      id: messageId,
      conversationId: roomId,
      mine: true,
      time: formatTime(sentAt),
      sentAt,
      text,
      ...(attachment ? { attachment } : {}),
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
    if (roomId) {
      setUnread((all) => ({ ...all, [roomId]: 0 }));
      markRoomRead(roomId);
    }
  }

  const loadOlder = useCallback(
    (roomId: string) => historyRef.current?.loadOlder(toServerId(roomId)),
    [],
  );

  function setDraft(roomId: string, value: string) {
    setDrafts((all) => ({ ...all, [roomId]: value }));
  }

  const setChatVisible = useCallback(
    (visible: boolean) => {
      chatVisibleRef.current = visible;
      const currentRoomId = selectedIdRef.current;
      if (visible && currentRoomId) {
        setUnread((all) => (all[currentRoomId] ? { ...all, [currentRoomId]: 0 } : all));
        markRoomRead(currentRoomId);
      }
    },
    [markRoomRead],
  );

  const totalUnread = useMemo(
    () => Object.values(unread).reduce((sum, count) => sum + count, 0),
    [unread],
  );

  useEffect(() => {
    document.title = totalUnread > 0 ? `(${totalUnread}) UTH CHAT` : DEFAULT_PAGE_TITLE;
  }, [totalUnread]);

  useEffect(() => {
    return () => {
      document.title = DEFAULT_PAGE_TITLE;
    };
  }, []);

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
            preview: `${last.mine ? 'Bạn' : last.senderName}: ${
              last.text ||
              (last.attachment
                ? `[${last.attachment.kind === 'picture' ? 'Ảnh' : 'Tệp'}] ${last.attachment.fileName}`
                : '')
            }`,
            time: last.sentAt ? formatListTime(last.sentAt) : last.time,
          }),
        };
      }),
    [baseRooms, messagesByRoom, unread],
  );

  return {
    status,
    rooms,
    totalUnread,
    selectedRoom: rooms.find((room) => room.id === selectedId) ?? null,
    messagesByRoom,
    historyByRoom,
    drafts,
    select,
    setChatVisible,
    loadOlder,
    retryHistory: (roomId: string) => historyRef.current?.retry(toServerId(roomId)),
    setDraft,
    send,
    retry,
    reconnect: () => connectionRef.current?.reconnect(),
  };
}
