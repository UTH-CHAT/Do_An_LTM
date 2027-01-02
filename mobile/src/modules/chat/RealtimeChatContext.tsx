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
import { AppState, type AppStateStatus } from 'react-native';
import * as Network from 'expo-network';

import { getAccessToken, refreshAccessToken, useAuth } from '@/modules/auth';
import { AppApiError } from '@/services/api/errors';
import {
  createUuid,
  openRealtimeConnection,
  validateRealtimeText,
  type RealtimeConnection,
  type RealtimeStatus,
} from '@/services/realtime/websocket';
import type { ConversationSummary } from '@/types/contracts';

import { formatAttachmentPreviewText } from './attachmentMessage';
import { clearAttachmentImageCache } from './attachmentUpload';
import {
  fetchConversations,
  getMaxOtherMemberReadSeq,
  resolveConversationDisplayName,
  resolveMemberDisplayName,
  type ApiConversationItem,
} from './chatApi';
import {
  computeRemainingUnreadAfterReceipt,
  resolveLatestReadTargetMessageId,
  sortConversationsByLatestActivity,
  type OrderedConversationCandidate,
} from './conversationOrdering';
import {
  createMessageHistoryManager,
  type MessageHistoryManager,
  type RoomHistoryState,
} from './messageHistoryManager';
import {
  compareSeq,
  dropOlderThan,
  mergeTimelineMessages,
  sortTimeline,
  type TimelineMessageItem,
} from './messageTimeline';
import {
  mergeMissedCalls,
  parseMissedCallEvent,
  type MissedCallItem,
} from './missedCall';

const ACK_TIMEOUT_MS = 10_000;
const NOTIFICATION_AUTO_DISMISS_MS = 5_000;
const PREFETCH_CONVERSATION_LIMIT = 10;
const NOT_READY_MESSAGE = 'Chưa kết nối được tới máy chủ. Tin nhắn chưa được gửi.';

const AUTH_ERROR_CODES = new Set([
  'ACCESS_TOKEN_EXPIRED',
  'AUTH_TOKEN_INVALID',
  'SESSION_REVOKED',
  'SESSION_UNAVAILABLE',
]);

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

type MessagesByConversation = Record<string, TimelineMessageItem[]>;

export interface RealtimeChatContextValue {
  status: RealtimeStatus;
  statusError: string | null;
  /** `true` khi máy không có mạng (expo-network: isConnected === false). */
  isOffline: boolean;
  conversations: ConversationSummary[];
  conversationsLoading: boolean;
  conversationsError: string | null;
  refreshConversations: () => Promise<void>;
  messagesByConversation: MessagesByConversation;
  missedCallsByConversation: Record<string, MissedCallItem[]>;
  historyByConversation: Record<string, RoomHistoryState>;
  memberCountByConversation: Record<string, number>;
  messageErrors: Record<string, MessageSendError>;
  activeNotification: IncomingNotification | null;
  dismissNotification: () => void;
  /** Nháp chưa gửi theo từng phòng; chỉ nằm trong RAM. */
  draftsByConversation: Record<string, string>;
  setDraft: (conversationId: string, text: string) => void;
  sendMessage: (conversationId: string, text: string) => string | null;
  retryMessage: (conversationId: string, messageId: string) => void;
  loadOlderMessages: (conversationId: string) => void;
  retryHistory: (conversationId: string) => void;
  markConversationRead: (conversationId: string) => void;
  setActiveConversation: (conversationId: string | null) => void;
  reconnect: () => void;
}

const RealtimeChatContext = createContext<RealtimeChatContextValue | null>(null);

function patchMessage(
  all: MessagesByConversation,
  messageId: string,
  patch: (item: TimelineMessageItem) => TimelineMessageItem,
): MessagesByConversation {
  for (const [roomId, items] of Object.entries(all)) {
    if (items.some((item) => item.messageId === messageId)) {
      return {
        ...all,
        [roomId]: sortTimeline(
          items.map((item) => (item.messageId === messageId ? patch(item) : item)),
        ),
      };
    }
  }
  return all;
}

function isAuthError(error: unknown): boolean {
  if (!(error instanceof AppApiError)) return false;
  return error.status === 401 || (error.code !== undefined && AUTH_ERROR_CODES.has(error.code));
}

/**
 * Quản lý kết nối WebSocket STOMP 1.2 và dữ liệu REST (`W3-BE-01`, `W3-BE-02`, `W3-BE-04`) cho nhóm `(app)`.
 * - Tự tải danh sách hội thoại, lịch sử tin nhắn và đồng bộ tin bị lỡ sau khi reconnect / quay lại app (`W3-IOS-11`).
 * - Gộp mượt tin lịch sử / đồng bộ với tin realtime theo `messageId` và `seq`, không trùng tin.
 * - Tự ngắt kết nối và xóa toàn bộ state RAM khi đăng xuất hoặc đổi tài khoản.
 */
export function RealtimeChatProvider({ children }: PropsWithChildren) {
  const { user, isAuthenticated, refreshUser } = useAuth();
  const userId = user?.id ?? null;
  const userIdentifier = user?.identifier ?? null;

  const [status, setStatus] = useState<RealtimeStatus>('connecting');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const isOfflineRef = useRef(false);
  const isAuthRequiredRef = useRef(false);
  const statusRef = useRef<RealtimeStatus>('connecting');
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;
  const [apiRooms, setApiRooms] = useState<ApiConversationItem[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [conversationsError, setConversationsError] = useState<string | null>(null);
  const [messagesByConversation, setMessagesByConversation] = useState<MessagesByConversation>({});
  const [missedCallsByConversation, setMissedCallsByConversation] = useState<Record<string, MissedCallItem[]>>({});
  const [historyByConversation, setHistoryByConversation] = useState<
    Record<string, RoomHistoryState>
  >({});
  const [messageErrors, setMessageErrors] = useState<Record<string, MessageSendError>>({});
  const [unreadByConversation, setUnreadByConversation] = useState<Record<string, number>>({});
  const [activityOrderByConversation, setActivityOrderByConversation] = useState<
    Record<string, number>
  >({});
  const [activeNotification, setActiveNotification] = useState<IncomingNotification | null>(null);
  const [draftsByConversation, setDraftsByConversation] = useState<Record<string, string>>({});

  const connectionRef = useRef<RealtimeConnection | null>(null);
  const historyManagerRef = useRef<MessageHistoryManager | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const messagesByConversationRef = useRef<MessagesByConversation>({});
  const apiRoomsByIdRef = useRef(new Map<string, ApiConversationItem>());
  const conversationsLoadedRef = useRef(false);
  const conversationsInFlightRef = useRef<Promise<void> | null>(null);
  const deniedRoomIdsRef = useRef(new Set<string>());
  const lastSentReadReceiptRef = useRef(new Map<string, string>());
  const pendingReadReceiptsRef = useRef(new Set<string>());
  const activityCounterRef = useRef(0);
  const hasConnectedOnceRef = useRef(false);
  const seenIdsRef = useRef(new Set<string>());
  const lastRequestRef = useRef(new Map<string, string>());
  const ackTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const notificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionGenRef = useRef(0);
  const currentUserRef = useRef(user);

  useEffect(() => {
    currentUserRef.current = user;
  }, [user]);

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

  const confirmStored = useCallback(
    (messageId: string) => {
      settleAckTimer(messageId);
      lastRequestRef.current.delete(messageId);
      clearMessageError(messageId);
    },
    [clearMessageError, settleAckTimer],
  );

  useEffect(() => {
    messagesByConversationRef.current = messagesByConversation;
  }, [messagesByConversation]);

  const bumpConversationActivity = useCallback((conversationId: string) => {
    activityCounterRef.current += 1;
    const order = activityCounterRef.current;
    setActivityOrderByConversation((prev) => ({
      ...prev,
      [conversationId]: order,
    }));
  }, []);

  const sendLatestReadReceipt = useCallback((conversationId: string) => {
    const activeUser = currentUserRef.current;
    if (!activeUser) return;

    const targetMessageId = resolveLatestReadTargetMessageId(
      messagesByConversationRef.current[conversationId],
      apiRoomsByIdRef.current.get(conversationId),
      activeUser.id,
    );
    if (!targetMessageId) {
      // Giữ phòng trong pendingReadReceiptsRef nếu có để gửi bù ngay khi lịch sử hoặc API phòng về.
      return;
    }

    if (lastSentReadReceiptRef.current.get(conversationId) === targetMessageId) {
      pendingReadReceiptsRef.current.delete(conversationId);
      return;
    }

    const sent = connectionRef.current?.sendReadReceipt(conversationId, targetMessageId);
    if (sent) {
      lastSentReadReceiptRef.current.set(conversationId, targetMessageId);
      pendingReadReceiptsRef.current.delete(conversationId);
    } else {
      pendingReadReceiptsRef.current.add(conversationId);
    }
  }, []);

  const flushPendingReadReceipts = useCallback(() => {
    for (const roomId of Array.from(pendingReadReceiptsRef.current)) {
      sendLatestReadReceipt(roomId);
    }
  }, [sendLatestReadReceipt]);

  const triggerAuthExpired = useCallback(() => {
    historyManagerRef.current?.stop();
    connectionRef.current?.stop();
    setSessionExpired(true);
    setStatusError('Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.');
    void refreshUser();
  }, [refreshUser]);

  const refreshConversations = useCallback(async () => {
    if (conversationsInFlightRef.current) {
      return conversationsInFlightRef.current;
    }

    const activeUser = currentUserRef.current;
    const token = getAccessToken();
    if (!activeUser || !token) {
      return;
    }

    const generation = sessionGenRef.current;
    setConversationsLoading(true);
    setConversationsError(null);

    const request = (async () => {
      try {
        const items = await fetchConversations(token);
        if (sessionGenRef.current !== generation) return;

        const nextRoomsMap = new Map(items.map((room) => [room.id, room]));
        apiRoomsByIdRef.current = nextRoomsMap;
        conversationsLoadedRef.current = true;
        setApiRooms(items);
        setConversationsError(null);

        setUnreadByConversation((prev) => {
          const next = { ...prev };
          for (const room of items) {
            if (
              activeConversationIdRef.current === room.id ||
              pendingReadReceiptsRef.current.has(room.id)
            ) {
              next[room.id] = 0;
            } else if (typeof room.unreadCount === 'number') {
              next[room.id] = room.unreadCount;
            }
          }
          return next;
        });

        flushPendingReadReceipts();

        // Cập nhật lại tên người gửi và trạng thái Đã xem cho các tin nhắn đã nhận trước khi API phòng về.
        setMessagesByConversation((all) => {
          let changed = false;
          const next: MessagesByConversation = { ...all };
          for (const [roomId, msgs] of Object.entries(all)) {
            const room = nextRoomsMap.get(roomId);
            if (!room || msgs.length === 0) continue;
            const maxOtherReadSeq = getMaxOtherMemberReadSeq(room, activeUser.id);
            let roomChanged = false;
            const updatedMsgs = msgs.map((msg) => {
              let nextMsg = msg;
              if (!msg.isOwn) {
                const resolved = resolveMemberDisplayName(room, activeUser, msg.senderId);
                if (resolved !== msg.senderName && (!msg.senderName || msg.senderName.startsWith('Thành viên #'))) {
                  nextMsg = { ...nextMsg, senderName: resolved };
                  roomChanged = true;
                }
              } else if (
                msg.status === 'SENT_SERVER' &&
                msg.seq &&
                maxOtherReadSeq &&
                compareSeq(msg.seq, maxOtherReadSeq) <= 0
              ) {
                nextMsg = { ...nextMsg, status: 'READ' };
                roomChanged = true;
              }
              return nextMsg;
            });
            if (roomChanged) {
              next[roomId] = updatedMsgs;
              changed = true;
            }
          }
          if (!changed) return all;
          messagesByConversationRef.current = next;
          return next;
        });

        const manager = historyManagerRef.current;
        if (manager) {
          const activeId = activeConversationIdRef.current;
          if (activeId && nextRoomsMap.has(activeId)) {
            manager.ensureLoaded(activeId);
          }
          for (const room of items.slice(0, PREFETCH_CONVERSATION_LIMIT)) {
            manager.ensureLoaded(room.id);
          }
        }
      } catch (error) {
        if (sessionGenRef.current !== generation) return;
        if (isAuthError(error)) {
          triggerAuthExpired();
          return;
        }
        setConversationsError('Không tải được danh sách hội thoại. Vui lòng thử lại.');
      } finally {
        if (sessionGenRef.current === generation) {
          setConversationsLoading(false);
          conversationsInFlightRef.current = null;
        }
      }
    })();

    conversationsInFlightRef.current = request;
    return request;
  }, [flushPendingReadReceipts, triggerAuthExpired]);

  useEffect(() => {
    const ackTimers = ackTimersRef.current;
    sessionGenRef.current += 1;

    if (!isAuthenticated || !user || !userId || !userIdentifier) {
      historyManagerRef.current?.stop();
      historyManagerRef.current = null;
      connectionRef.current?.stop();
      connectionRef.current = null;
      ackTimers.forEach((timer) => clearTimeout(timer));
      ackTimers.clear();
      seenIdsRef.current.clear();
      lastRequestRef.current.clear();
      lastSentReadReceiptRef.current.clear();
      pendingReadReceiptsRef.current.clear();
      activityCounterRef.current = 0;
      hasConnectedOnceRef.current = false;
      deniedRoomIdsRef.current.clear();
      apiRoomsByIdRef.current.clear();
      conversationsLoadedRef.current = false;
      conversationsInFlightRef.current = null;
      activeConversationIdRef.current = null;
      clearAttachmentImageCache();
      dismissNotification();
      setApiRooms([]);
      setConversationsLoading(false);
      setConversationsError(null);
      setMessagesByConversation({});
      setMissedCallsByConversation({});
      setHistoryByConversation({});
      setMessageErrors({});
      setUnreadByConversation({});
      setActivityOrderByConversation({});
      setSessionExpired(false);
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
    pendingReadReceiptsRef.current.clear();
    activityCounterRef.current = 0;
    hasConnectedOnceRef.current = false;
    deniedRoomIdsRef.current.clear();
    apiRoomsByIdRef.current.clear();
    conversationsLoadedRef.current = false;
    conversationsInFlightRef.current = null;
    clearAttachmentImageCache();
    dismissNotification();
    setApiRooms([]);
    setConversationsError(null);
    setMessagesByConversation({});
    setMissedCallsByConversation({});
    setHistoryByConversation({});
    setMessageErrors({});
    setUnreadByConversation({});
    setActivityOrderByConversation({});
    setSessionExpired(false);
    setStatusError(null);

    const historyManager = createMessageHistoryManager({
      getAccessToken,
      handlers: {
        onMessages(conversationId, items, startsOver) {
          items.forEach((item) => {
            seenIdsRef.current.add(item.messageId);
            confirmStored(item.messageId);
          });
          const room = apiRoomsByIdRef.current.get(conversationId);
          const maxOtherReadSeq = getMaxOtherMemberReadSeq(room, user.id);

          const mapped: TimelineMessageItem[] = items.map((item) => {
            const isOwn = item.senderId === user.id;
            const isRead = Boolean(
              isOwn && maxOtherReadSeq && compareSeq(item.seq, maxOtherReadSeq) <= 0,
            );
            return {
              messageId: item.messageId,
              conversationId: item.conversationId,
              senderId: item.senderId,
              senderName: resolveMemberDisplayName(room, user, item.senderId),
              seq: item.seq,
              text: item.text,
              sentAt: item.sentAt,
              status: isRead ? 'READ' : 'SENT_SERVER',
              isOwn,
            };
          });

          setMessagesByConversation((all) => {
            const known = all[conversationId] ?? [];
            const kept = startsOver && mapped[0] ? dropOlderThan(known, mapped[0]) : known;
            const merged = mergeTimelineMessages(kept, mapped);
            const next = {
              ...all,
              [conversationId]: merged,
            };
            messagesByConversationRef.current = next;
            return next;
          });

          if (deniedRoomIdsRef.current.delete(conversationId)) {
            historyManager.refresh(conversationId);
          }

          if (activeConversationIdRef.current === conversationId) {
            sendLatestReadReceipt(conversationId);
          }
        },
        onState(conversationId, state) {
          setHistoryByConversation((prev) => ({
            ...prev,
            [conversationId]: state,
          }));
        },
        onDenied(conversationId) {
          deniedRoomIdsRef.current.add(conversationId);
          setMessagesByConversation((all) => {
            const next = { ...all, [conversationId]: [] };
            messagesByConversationRef.current = next;
            return next;
          });
          setUnreadByConversation((all) => ({ ...all, [conversationId]: 0 }));
        },
        onAuthRequired() {
          triggerAuthExpired();
        },
      },
    });
    historyManagerRef.current = historyManager;

    void refreshConversations();

    const connection = openRealtimeConnection({
      getAccessToken,
      refreshAccessToken,
      onStatus(nextStatus, detail) {
        setStatus(nextStatus);
        setStatusError(detail ?? null);
        if (nextStatus === 'ready') {
          if (activeConversationIdRef.current) {
            sendLatestReadReceipt(activeConversationIdRef.current);
          }
          flushPendingReadReceipts();
          historyManager.refresh();
          if (!conversationsLoadedRef.current || hasConnectedOnceRef.current) {
            void refreshConversations();
          }
          hasConnectedOnceRef.current = true;
        } else if (nextStatus === 'auth-required') {
          triggerAuthExpired();
        }
      },
      onCallState(event) {
        const activeUser = currentUserRef.current;
        if (!activeUser || deniedRoomIdsRef.current.has(event.conversationId)) {
          return;
        }
        const missedCall = parseMissedCallEvent(event, activeUser.id);
        if (!missedCall) return;
        setMissedCallsByConversation((prev) => {
          const existing = prev[missedCall.conversationId] ?? [];
          const next = mergeMissedCalls(existing, [missedCall]);
          if (next === existing) return prev;
          return {
            ...prev,
            [missedCall.conversationId]: next,
          };
        });
      },
      onReceipt(receipt) {
        if (deniedRoomIdsRef.current.has(receipt.conversationId)) {
          return;
        }
        if (receipt.userId === user.id) {
          // Đồng bộ trạng thái đã đọc từ tab/thiết bị khác của chính tài khoản này (W3-BE-06).
          setActiveNotification((current) => {
            if (current?.conversationId !== receipt.conversationId) return current;
            if (notificationTimerRef.current !== null) {
              clearTimeout(notificationTimerRef.current);
              notificationTimerRef.current = null;
            }
            return null;
          });
          const remaining = computeRemainingUnreadAfterReceipt(
            messagesByConversationRef.current[receipt.conversationId],
            receipt.messageId,
          );
          setUnreadByConversation((all) => ({
            ...all,
            [receipt.conversationId]: remaining ?? 0,
          }));
          if (remaining === null) {
            void refreshConversations();
          }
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
          const next = { ...all, [receipt.conversationId]: nextItems };
          messagesByConversationRef.current = next;
          return next;
        });
      },
      onAck(messageId, conversationId, storedAt) {
        confirmStored(messageId);
        setMessagesByConversation((all) => {
          const next = patchMessage(all, messageId, (item) =>
            item.isOwn && item.conversationId === conversationId
              ? {
                  ...item,
                  sentAt: storedAt ?? item.sentAt,
                  status: item.status === 'READ' ? 'READ' : 'SENT_SERVER',
                }
              : item,
          );
          messagesByConversationRef.current = next;
          return next;
        });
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
        if (deniedRoomIdsRef.current.has(incoming.conversationId)) {
          return;
        }

        const alreadySeen = seenIdsRef.current.has(incoming.messageId);
        const alreadyInList = (messagesByConversationRef.current[incoming.conversationId] ?? []).some(
          (msg) => msg.messageId === incoming.messageId,
        );
        seenIdsRef.current.add(incoming.messageId);
        confirmStored(incoming.messageId);

        const room = apiRoomsByIdRef.current.get(incoming.conversationId);
        const isOwn = incoming.senderId === user.id;
        const senderName = resolveMemberDisplayName(room, user, incoming.senderId);
        const item: TimelineMessageItem = {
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
          const merged = mergeTimelineMessages(all[incoming.conversationId] ?? [], [item]);
          const next = {
            ...all,
            [incoming.conversationId]: merged,
          };
          messagesByConversationRef.current = next;
          return next;
        });

        if (!alreadySeen && !alreadyInList) {
          bumpConversationActivity(incoming.conversationId);
        }

        // Có tin từ phòng mới chưa nằm trong danh sách local thì tải lại danh sách phòng từ API.
        if (!room && conversationsLoadedRef.current) {
          void refreshConversations();
        }

        if (!isOwn && activeConversationIdRef.current === incoming.conversationId) {
          const sent = connectionRef.current?.sendReadReceipt(
            incoming.conversationId,
            incoming.messageId,
          );
          if (sent) {
            lastSentReadReceiptRef.current.set(incoming.conversationId, incoming.messageId);
            pendingReadReceiptsRef.current.delete(incoming.conversationId);
          } else {
            pendingReadReceiptsRef.current.add(incoming.conversationId);
          }
        } else if (
          !alreadySeen &&
          !alreadyInList &&
          !isOwn &&
          activeConversationIdRef.current !== incoming.conversationId
        ) {
          setUnreadByConversation((all) => ({
            ...all,
            [incoming.conversationId]: (all[incoming.conversationId] ?? 0) + 1,
          }));

          showNotification({
            id: incoming.messageId,
            conversationId: incoming.conversationId,
            conversationName: room
              ? resolveConversationDisplayName(room, user.id)
              : `Phòng ${incoming.conversationId}`,
            isGroup: room?.type === 'GROUP',
            senderName,
            text: formatAttachmentPreviewText(incoming.text),
            sentAt: incoming.sentAt,
          });
        }
      },
    });

    connectionRef.current = connection;

    return () => {
      historyManager.stop();
      historyManagerRef.current = null;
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
    confirmStored,
    settleAckTimer,
    dismissNotification,
    showNotification,
    sendLatestReadReceipt,
    flushPendingReadReceipts,
    bumpConversationActivity,
    refreshConversations,
    triggerAuthExpired,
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

  const setDraft = useCallback((conversationId: string, text: string) => {
    setDraftsByConversation((all) => {
      if (text === '') {
        if (!(conversationId in all)) return all;
        const { [conversationId]: _removed, ...rest } = all;
        return rest;
      }
      return all[conversationId] === text ? all : { ...all, [conversationId]: text };
    });
  }, []);

  // Xóa nháp khi đổi/thoát tài khoản. Cố ý tách khỏi effect kết nối realtime (phụ thuộc `user`,
  // có thể chạy lại khi refreshUser()) để không mất nháp của cùng tài khoản.
  useEffect(() => {
    setDraftsByConversation({});
  }, [userId]);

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
      const optimisticMessage: TimelineMessageItem = {
        messageId,
        conversationId,
        senderId: user.id,
        senderName: user.displayName,
        text,
        sentAt: new Date().toISOString(),
        status: 'LOCAL_PENDING',
        isOwn: true,
      };

      setMessagesByConversation((all) => {
        const merged = mergeTimelineMessages(all[conversationId] ?? [], [optimisticMessage]);
        const next = {
          ...all,
          [conversationId]: merged,
        };
        messagesByConversationRef.current = next;
        return next;
      });
      bumpConversationActivity(conversationId);
      return null;
    },
    [bumpConversationActivity, transmit, user],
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

  const loadOlderMessages = useCallback((conversationId: string) => {
    historyManagerRef.current?.loadOlder(conversationId);
  }, []);

  const retryHistory = useCallback((conversationId: string) => {
    historyManagerRef.current?.retry(conversationId);
  }, []);

  const markConversationRead = useCallback(
    (conversationId: string) => {
      setUnreadByConversation((all) => {
        if (!all[conversationId]) return all;
        return { ...all, [conversationId]: 0 };
      });
      pendingReadReceiptsRef.current.add(conversationId);
      sendLatestReadReceipt(conversationId);
    },
    [sendLatestReadReceipt],
  );

  const setActiveConversation = useCallback(
    (conversationId: string | null) => {
      activeConversationIdRef.current = conversationId;
      if (conversationId) {
        setUnreadByConversation((all) => {
          if (!all[conversationId]) return all;
          return { ...all, [conversationId]: 0 };
        });
        pendingReadReceiptsRef.current.add(conversationId);
        setActiveNotification((current) => {
          if (current?.conversationId !== conversationId) return current;
          if (notificationTimerRef.current !== null) {
            clearTimeout(notificationTimerRef.current);
            notificationTimerRef.current = null;
          }
          return null;
        });
        historyManagerRef.current?.ensureLoaded(conversationId);
        sendLatestReadReceipt(conversationId);
      }
    },
    [sendLatestReadReceipt],
  );

  // Theo dõi mạng của máy (dùng chung cho mọi màn trong nhóm `(app)`).
  useEffect(() => {
    let cancelled = false;
    let receivedEvent = false;

    const applyNetworkState = (offline: boolean) => {
      const wasOffline = isOfflineRef.current;
      isOfflineRef.current = offline;
      setIsOffline(offline);
      // Có mạng lại: client cũ có thể đã chết mà chưa đóng, nên buộc dựng lại.
      // `force` chỉ giữ đúng một client tại một thời điểm (bỏ client cũ trước khi mở mới).
      if (wasOffline && !offline && !isAuthRequiredRef.current) {
        setStatusError(null);
        connectionRef.current?.reconnect({ force: true });
      }
    };

    const subscription = Network.addNetworkStateListener((state) => {
      receivedEvent = true;
      applyNetworkState(state.isConnected === false);
    });

    Network.getNetworkStateAsync()
      .then((state) => {
        if (cancelled || receivedEvent) return;
        applyNetworkState(state.isConnected === false);
      })
      .catch(() => {
        // Không đọc được trạng thái mạng: coi như có mạng.
      });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  const reconnect = useCallback(() => {
    if (isAuthRequiredRef.current) return;
    void (async () => {
      // Kiểm tra lại mạng để nút "Kết nối lại" không dựng kết nối khi chắc chắn chưa có mạng.
      try {
        const state = await Network.getNetworkStateAsync();
        if (state.isConnected === false) {
          isOfflineRef.current = true;
          setIsOffline(true);
          return;
        }
      } catch {
        // Bỏ qua, thử kết nối bình thường.
      }
      if (isAuthRequiredRef.current) return;
      isOfflineRef.current = false;
      setIsOffline(false);
      setStatusError(null);
      connectionRef.current?.reconnect({ force: true });
    })();
  }, []);

  const memberCountByConversation = useMemo<Record<string, number>>(() => {
    const counts: Record<string, number> = {};
    for (const room of apiRooms) {
      counts[room.id] = room.members.length;
    }
    return counts;
  }, [apiRooms]);

  const conversations = useMemo<ConversationSummary[]>(() => {
    if (!user) return [];

    const candidates: OrderedConversationCandidate[] = apiRooms.map((room, apiIndex) => {
      const items = messagesByConversation[room.id] ?? [];
      const latestConfirmed =
        items.filter((msg) => msg.status !== 'ERROR').pop() ?? items[items.length - 1];

      let lastMessagePreview = 'Chưa có tin nhắn';
      let lastMessageAt: string | undefined;

      if (latestConfirmed) {
        const senderLabel = latestConfirmed.isOwn
          ? 'Bạn'
          : latestConfirmed.senderName ?? resolveMemberDisplayName(room, user, latestConfirmed.senderId);
        lastMessagePreview = `${senderLabel}: ${formatAttachmentPreviewText(latestConfirmed.text)}`;
        lastMessageAt = latestConfirmed.sentAt;
      } else if (room.lastMessage) {
        const senderLabel =
          room.lastMessage.senderId === user.id ? 'Bạn' : room.lastMessage.senderDisplayName;
        lastMessagePreview = `${senderLabel}: ${formatAttachmentPreviewText(room.lastMessage.text)}`;
        lastMessageAt = room.lastMessage.sentAt ?? undefined;
      }

      return {
        apiIndex,
        activityOrder: activityOrderByConversation[room.id] ?? 0,
        summary: {
          id: room.id,
          name: resolveConversationDisplayName(room, user.id),
          isGroup: room.type === 'GROUP',
          lastMessagePreview,
          lastMessageAt,
          unreadCount: unreadByConversation[room.id] ?? room.unreadCount ?? 0,
        },
      };
    });

    return sortConversationsByLatestActivity(candidates);
  }, [activityOrderByConversation, apiRooms, messagesByConversation, unreadByConversation, user]);

  // Khi app quay lại foreground từ background mà kết nối WS đang `ready`,
  // chủ động gọi sync để không bỏ lỡ tin gửi trong lúc app tạm dừng (W3-IOS-11).
  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    let lastAppState: AppStateStatus = (AppState.currentState ?? 'active') as AppStateStatus;

    const subscription = AppState.addEventListener('change', (nextState) => {
      const resumedFromBackground = lastAppState === 'background' && nextState === 'active';
      lastAppState = nextState;

      if (
        resumedFromBackground &&
        isAuthenticatedRef.current &&
        !isOfflineRef.current &&
        !isAuthRequiredRef.current &&
        statusRef.current === 'ready'
      ) {
        historyManagerRef.current?.refresh();
        void refreshConversations();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [isAuthenticated, refreshConversations, userId]);

  const effectiveStatus: RealtimeStatus = sessionExpired ? 'auth-required' : status;
  isAuthRequiredRef.current = effectiveStatus === 'auth-required';
  statusRef.current = effectiveStatus;

  const value = useMemo<RealtimeChatContextValue>(
    () => ({
      status: effectiveStatus,
      statusError,
      isOffline,
      conversations,
      conversationsLoading,
      conversationsError,
      refreshConversations,
      messagesByConversation,
      missedCallsByConversation,
      historyByConversation,
      memberCountByConversation,
      messageErrors,
      draftsByConversation,
      setDraft,
      activeNotification,
      dismissNotification,
      sendMessage,
      retryMessage,
      loadOlderMessages,
      retryHistory,
      markConversationRead,
      setActiveConversation,
      reconnect,
    }),
    [
      effectiveStatus,
      statusError,
      isOffline,
      conversations,
      conversationsLoading,
      conversationsError,
      refreshConversations,
      messagesByConversation,
      missedCallsByConversation,
      historyByConversation,
      memberCountByConversation,
      messageErrors,
      draftsByConversation,
      setDraft,
      activeNotification,
      dismissNotification,
      sendMessage,
      retryMessage,
      loadOlderMessages,
      retryHistory,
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
