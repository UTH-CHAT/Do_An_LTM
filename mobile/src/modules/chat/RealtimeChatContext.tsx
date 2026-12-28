import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import { getAccessToken, useAuth } from '@/modules/auth';
import {
  createUuid,
  openRealtimeConnection,
  validateRealtimeText,
  type RealtimeConnection,
  type RealtimeStatus,
} from '@/services/realtime/websocket';
import type { ChatMessageItem, ConversationSummary } from '@/types/contracts';

import { getRealtimeConversations, resolveSenderName } from './realtimeRooms';

const ACK_TIMEOUT_MS = 10_000;
const NOTIFICATION_AUTO_DISMISS_MS = 5_000;
const NOT_READY_MESSAGE = 'Chưa kết nối được tới máy chủ. Tin nhắn chưa được gửi.';

export interface MessageSendError {
  reason: string;
  retryable: boolean;
}

export interface IncomingNotification {
  id: string;
  conversationId: string;
  conversationName: string;
  isGroup: boolean;
  senderName: string;
  text: string;
  sentAt: string;
}

type MessagesByConversation = Record<string, ChatMessageItem[]>;

export interface RealtimeChatContextValue {
  status: RealtimeStatus;
  statusError: string | null;
  conversations: ConversationSummary[];
  messagesByConversation: MessagesByConversation;
  messageErrors: Record<string, MessageSendError>;
  activeNotification: IncomingNotification | null;
  dismissNotification: () => void;
  sendMessage: (conversationId: string, text: string) => string | null;
  retryMessage: (conversationId: string, messageId: string) => void;
  markConversationRead: (conversationId: string) => void;
  setActiveConversation: (conversationId: string | null) => void;
  reconnect: () => void;
}

const RealtimeChatContext = createContext<RealtimeChatContextValue | null>(null);

function patchMessage(
  all: MessagesByConversation,
  messageId: string,
  patch: (item: ChatMessageItem) => ChatMessageItem,
): MessagesByConversation {
  for (const [roomId, items] of Object.entries(all)) {
    if (items.some((item) => item.messageId === messageId)) {
      return {
        ...all,
        [roomId]: items.map((item) => (item.messageId === messageId ? patch(item) : item)),
      };
    }
  }
  return all;
}

/**
 * Quản lý kết nối WebSocket STOMP 1.2 dùng chung cho nhóm màn hình `(app)`.
 * - Tự kết nối khi đã đăng nhập, giữ xuyên suốt giữa `conversations` và `chat/[id]`.
 * - Tự ngắt kết nối và xóa toàn bộ state RAM khi đăng xuất hoặc đổi tài khoản.
 */
export function RealtimeChatProvider({ children }: PropsWithChildren) {
  const { user, isAuthenticated, refreshUser } = useAuth();
  const userId = user?.id ?? null;
  const userIdentifier = user?.identifier ?? null;

  const [status, setStatus] = useState<RealtimeStatus>('connecting');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [messagesByConversation, setMessagesByConversation] = useState<MessagesByConversation>({});
  const [messageErrors, setMessageErrors] = useState<Record<string, MessageSendError>>({});
  const [unreadByConversation, setUnreadByConversation] = useState<Record<string, number>>({});
  const [activeNotification, setActiveNotification] = useState<IncomingNotification | null>(null);

  const connectionRef = useRef<RealtimeConnection | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const messagesByConversationRef = useRef<MessagesByConversation>({});
  const lastSentReadReceiptRef = useRef(new Map<string, string>());
  const seenIdsRef = useRef(new Set<string>());
  const lastRequestRef = useRef(new Map<string, string>());
  const ackTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const notificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissNotification = useCallback(() => {
    if (notificationTimerRef.current !== null) {
      clearTimeout(notificationTimerRef.current);
      notificationTimerRef.current = null;
    }
    setActiveNotification(null);
  }, []);

  const showNotification = useCallback((notification: IncomingNotification) => {
    if (notificationTimerRef.current !== null) {
      clearTimeout(notificationTimerRef.current);
    }
    setActiveNotification(notification);
    notificationTimerRef.current = setTimeout(() => {
      notificationTimerRef.current = null;
      setActiveNotification((current) => (current?.id === notification.id ? null : current));
    }, NOTIFICATION_AUTO_DISMISS_MS);
  }, []);

  const settleAckTimer = useCallback((messageId: string) => {
    const existing = ackTimersRef.current.get(messageId);
    if (existing !== undefined) {
      clearTimeout(existing);
      ackTimersRef.current.delete(messageId);
    }
  }, []);

  const clearMessageError = useCallback((messageId: string) => {
    setMessageErrors((prev) => {
      if (!(messageId in prev)) return prev;
      const next = { ...prev };
      delete next[messageId];
      return next;
    });
  }, []);

  useEffect(() => {
    messagesByConversationRef.current = messagesByConversation;
  }, [messagesByConversation]);

  const sendLatestReadReceipt = useCallback((conversationId: string) => {
    const items = messagesByConversationRef.current[conversationId];
    if (!items || items.length === 0) return;

    let latestOtherMessageId: string | null = null;
    for (let i = items.length - 1; i >= 0; i -= 1) {
      if (!items[i].isOwn) {
        latestOtherMessageId = items[i].messageId;
        break;
      }
    }
    if (!latestOtherMessageId) return;
    if (lastSentReadReceiptRef.current.get(conversationId) === latestOtherMessageId) return;

    const sent = connectionRef.current?.sendReadReceipt(conversationId, latestOtherMessageId);
    if (sent) {
      lastSentReadReceiptRef.current.set(conversationId, latestOtherMessageId);
    }
  }, []);

  useEffect(() => {
    const ackTimers = ackTimersRef.current;

    if (!isAuthenticated || !user || !userId || !userIdentifier) {
      connectionRef.current?.stop();
      connectionRef.current = null;
      ackTimers.forEach((timer) => clearTimeout(timer));
      ackTimers.clear();
      seenIdsRef.current.clear();
      lastRequestRef.current.clear();
      lastSentReadReceiptRef.current.clear();
      activeConversationIdRef.current = null;
      dismissNotification();
      setMessagesByConversation({});
      setMessageErrors({});
      setUnreadByConversation({});
      setStatus('connecting');
      setStatusError(null);
      return;
    }

    // Reset state riêng cho tài khoản đang đăng nhập (tránh rò tin khi đổi tài khoản).
    ackTimers.forEach((timer) => clearTimeout(timer));
    ackTimers.clear();
    seenIdsRef.current.clear();
    lastRequestRef.current.clear();
    lastSentReadReceiptRef.current.clear();
    dismissNotification();
    setMessagesByConversation({});
    setMessageErrors({});
    setUnreadByConversation({});
    setStatusError(null);

    const userRooms = getRealtimeConversations(user);
    const roomsById = new Map(userRooms.map((room) => [room.id, room]));
    const allowedRoomIds = new Set(roomsById.keys());

    const connection = openRealtimeConnection({
      getAccessToken,
      onStatus(nextStatus, detail) {
        setStatus(nextStatus);
        setStatusError(detail ?? null);
        if (nextStatus === 'ready' && activeConversationIdRef.current) {
          sendLatestReadReceipt(activeConversationIdRef.current);
        } else if (nextStatus === 'auth-required') {
          void refreshUser();
        }
      },
      onReceipt(receipt) {
        if (!allowedRoomIds.has(receipt.conversationId) || receipt.userId === user.id) {
          return;
        }
        setMessagesByConversation((all) => {
          const items = all[receipt.conversationId];
          if (!items || items.length === 0) return all;
          const targetIdx = items.findIndex((item) => item.messageId === receipt.messageId);
          if (targetIdx === -1) return all;

          let changed = false;
          const nextItems = items.map((item, idx) => {
            if (idx <= targetIdx && item.isOwn && item.status === 'SENT_SERVER') {
              changed = true;
              return { ...item, status: 'READ' as const };
            }
            return item;
          });
          if (!changed) return all;
          return { ...all, [receipt.conversationId]: nextItems };
        });
      },
      onAck(messageId, conversationId) {
        settleAckTimer(messageId);
        lastRequestRef.current.delete(messageId);
        clearMessageError(messageId);
        setMessagesByConversation((all) =>
          patchMessage(all, messageId, (item) =>
            item.isOwn && item.conversationId === conversationId
              ? { ...item, status: 'SENT_SERVER' }
              : item,
          ),
        );
      },
      onError(error) {
        const entry = Array.from(lastRequestRef.current.entries()).find(
          ([, requestId]) => requestId === error.requestId,
        );
        if (!entry) return;
        const [messageId] = entry;
        settleAckTimer(messageId);
        setMessageErrors((prev) => ({
          ...prev,
          [messageId]: { reason: error.message, retryable: error.retryable },
        }));
        setMessagesByConversation((all) =>
          patchMessage(all, messageId, (item) => ({ ...item, status: 'ERROR' })),
        );
      },
      onMessage(incoming) {
        if (
          !allowedRoomIds.has(incoming.conversationId) ||
          seenIdsRef.current.has(incoming.messageId)
        ) {
          return;
        }
        seenIdsRef.current.add(incoming.messageId);

        const isOwn = incoming.senderId === user.id;
        const senderName = resolveSenderName(user, incoming.conversationId, incoming.senderId);
        const item: ChatMessageItem = {
          messageId: incoming.messageId,
          conversationId: incoming.conversationId,
          senderId: incoming.senderId,
          senderName,
          text: incoming.text,
          sentAt: incoming.sentAt,
          status: 'SENT_SERVER',
          isOwn,
        };

        setMessagesByConversation((all) => {
          const next = {
            ...all,
            [incoming.conversationId]: [...(all[incoming.conversationId] ?? []), item],
          };
          messagesByConversationRef.current = next;
          return next;
        });

        if (!isOwn && activeConversationIdRef.current === incoming.conversationId) {
          const sent = connectionRef.current?.sendReadReceipt(
            incoming.conversationId,
            incoming.messageId,
          );
          if (sent) {
            lastSentReadReceiptRef.current.set(incoming.conversationId, incoming.messageId);
          }
        } else if (!isOwn && activeConversationIdRef.current !== incoming.conversationId) {
          setUnreadByConversation((all) => ({
            ...all,
            [incoming.conversationId]: (all[incoming.conversationId] ?? 0) + 1,
          }));

          const room = roomsById.get(incoming.conversationId);
          showNotification({
            id: incoming.messageId,
            conversationId: incoming.conversationId,
            conversationName: room?.name ?? `Phòng ${incoming.conversationId}`,
            isGroup: room?.isGroup ?? false,
            senderName,
            text: incoming.text,
            sentAt: incoming.sentAt,
          });
        }
      },
    });

    connectionRef.current = connection;

    return () => {
      connection.stop();
      connectionRef.current = null;
      ackTimers.forEach((timer) => clearTimeout(timer));
      ackTimers.clear();
      if (notificationTimerRef.current !== null) {
        clearTimeout(notificationTimerRef.current);
        notificationTimerRef.current = null;
      }
    };
  }, [
    isAuthenticated,
    user,
    userId,
    userIdentifier,
    refreshUser,
    settleAckTimer,
    clearMessageError,
    dismissNotification,
    showNotification,
    sendLatestReadReceipt,
  ]);

  const transmit = useCallback(
    (messageId: string, conversationId: string, text: string): boolean => {
      const requestId = createUuid();
      const sent = connectionRef.current?.send({
        requestId,
        messageId,
        conversationId,
        text,
      });
      if (!sent) return false;

      lastRequestRef.current.set(messageId, requestId);
      settleAckTimer(messageId);
      ackTimersRef.current.set(
        messageId,
        setTimeout(() => {
          ackTimersRef.current.delete(messageId);
          setMessageErrors((prev) => ({
            ...prev,
            [messageId]: {
              reason: 'Máy chủ chưa xác nhận tin nhắn.',
              retryable: true,
            },
          }));
          setMessagesByConversation((all) =>
            patchMessage(all, messageId, (item) =>
              item.status === 'LOCAL_PENDING' ? { ...item, status: 'ERROR' } : item,
            ),
          );
        }, ACK_TIMEOUT_MS),
      );
      return true;
    },
    [settleAckTimer],
  );

  const sendMessage = useCallback(
    (conversationId: string, rawText: string): string | null => {
      if (!user) return 'Vui lòng đăng nhập lại.';
      const text = rawText.trim();
      const invalid = validateRealtimeText(text);
      if (invalid) return invalid;

      const messageId = createUuid();
      if (!transmit(messageId, conversationId, text)) {
        return NOT_READY_MESSAGE;
      }

      seenIdsRef.current.add(messageId);
      const optimisticMessage: ChatMessageItem = {
        messageId,
        conversationId,
        senderId: user.id,
        senderName: user.displayName,
        text,
        sentAt: new Date().toISOString(),
        status: 'LOCAL_PENDING',
        isOwn: true,
      };

      setMessagesByConversation((all) => ({
        ...all,
        [conversationId]: [...(all[conversationId] ?? []), optimisticMessage],
      }));
      return null;
    },
    [transmit, user],
  );

  const retryMessage = useCallback(
    (conversationId: string, messageId: string) => {
      const target = messagesByConversation[conversationId]?.find(
        (item) => item.messageId === messageId,
      );
      const err = messageErrors[messageId];
      if (!target || target.status !== 'ERROR' || err?.retryable === false) return;
      if (ackTimersRef.current.has(messageId)) return;
      if (!transmit(messageId, conversationId, target.text)) return;

      clearMessageError(messageId);
      setMessagesByConversation((all) =>
        patchMessage(all, messageId, (item) => ({ ...item, status: 'LOCAL_PENDING' })),
      );
    },
    [clearMessageError, messageErrors, messagesByConversation, transmit],
  );

  const markConversationRead = useCallback((conversationId: string) => {
    setUnreadByConversation((all) => {
      if (!all[conversationId]) return all;
      return { ...all, [conversationId]: 0 };
    });
  }, []);

  const setActiveConversation = useCallback((conversationId: string | null) => {
    activeConversationIdRef.current = conversationId;
    if (conversationId) {
      setUnreadByConversation((all) => {
        if (!all[conversationId]) return all;
        return { ...all, [conversationId]: 0 };
      });
      setActiveNotification((current) => {
        if (current?.conversationId !== conversationId) return current;
        if (notificationTimerRef.current !== null) {
          clearTimeout(notificationTimerRef.current);
          notificationTimerRef.current = null;
        }
        return null;
      });
      sendLatestReadReceipt(conversationId);
    }
  }, [sendLatestReadReceipt]);

  const reconnect = useCallback(() => {
    setStatusError(null);
    connectionRef.current?.reconnect();
  }, []);

  const baseConversations = useMemo(() => getRealtimeConversations(user), [user]);

  const conversations = useMemo<ConversationSummary[]>(
    () =>
      baseConversations.map((room) => {
        const items = messagesByConversation[room.id] ?? [];
        const last = items[items.length - 1];
        return {
          ...room,
          unreadCount: unreadByConversation[room.id] ?? 0,
          ...(last
            ? {
                lastMessagePreview: `${last.isOwn ? 'Bạn' : last.senderName ?? 'Thành viên'}: ${last.text}`,
                lastMessageAt: last.sentAt,
              }
            : {}),
        };
      }),
    [baseConversations, messagesByConversation, unreadByConversation],
  );

  const value = useMemo<RealtimeChatContextValue>(
    () => ({
      status,
      statusError,
      conversations,
      messagesByConversation,
      messageErrors,
      activeNotification,
      dismissNotification,
      sendMessage,
      retryMessage,
      markConversationRead,
      setActiveConversation,
      reconnect,
    }),
    [
      status,
      statusError,
      conversations,
      messagesByConversation,
      messageErrors,
      activeNotification,
      dismissNotification,
      sendMessage,
      retryMessage,
      markConversationRead,
      setActiveConversation,
      reconnect,
    ],
  );

  return (
    <RealtimeChatContext.Provider value={value}>
      {children}
    </RealtimeChatContext.Provider>
  );
}

export function useRealtimeChat(): RealtimeChatContextValue {
  const value = useContext(RealtimeChatContext);
  if (!value) {
    throw new Error('useRealtimeChat phải được sử dụng bên trong RealtimeChatProvider.');
  }
  return value;
}
