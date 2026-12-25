import { useSyncExternalStore } from 'react';

import type { ChatMessageItem, ConversationSummary } from '@/types/contracts';

import {
  MOCK_CONVERSATIONS,
  MOCK_CURRENT_USER,
  MOCK_MESSAGES_BY_CONVERSATION,
} from './mockData';

interface MockChatState {
  conversations: ConversationSummary[];
  messagesByConversation: Record<string, ChatMessageItem[]>;
}

let state: MockChatState = {
  conversations: MOCK_CONVERSATIONS.map((item) => ({ ...item })),
  messagesByConversation: Object.fromEntries(
    Object.entries(MOCK_MESSAGES_BY_CONVERSATION).map(([id, items]) => [
      id,
      items.map((msg) => ({ ...msg })),
    ]),
  ),
};

const listeners = new Set<() => void>();
const pendingTimers = new Set<ReturnType<typeof setTimeout>>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): MockChatState {
  return state;
}

export function markConversationRead(conversationId: string) {
  const target = state.conversations.find((item) => item.id === conversationId);
  if (!target || !target.unreadCount) return;

  state = {
    ...state,
    conversations: state.conversations.map((item) =>
      item.id === conversationId ? { ...item, unreadCount: 0 } : item,
    ),
  };
  emitChange();
}

export function sendMockMessage(conversationId: string, rawText: string) {
  const text = rawText.trim();
  if (!text) return;

  const nowIso = new Date().toISOString();
  const messageId = `mock-${conversationId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const newMessage: ChatMessageItem = {
    messageId,
    conversationId,
    senderId: MOCK_CURRENT_USER.id,
    senderName: MOCK_CURRENT_USER.displayName,
    text,
    sentAt: nowIso,
    status: 'LOCAL_PENDING',
    isOwn: true,
  };

  const currentMessages = state.messagesByConversation[conversationId] ?? [];
  state = {
    conversations: state.conversations.map((item) =>
      item.id === conversationId
        ? {
            ...item,
            lastMessagePreview: `Bạn: ${text}`,
            lastMessageAt: nowIso,
            unreadCount: 0,
          }
        : item,
    ),
    messagesByConversation: {
      ...state.messagesByConversation,
      [conversationId]: [...currentMessages, newMessage],
    },
  };
  emitChange();

  const timer = setTimeout(() => {
    pendingTimers.delete(timer);
    const roomMessages = state.messagesByConversation[conversationId];
    if (!roomMessages) return;

    state = {
      ...state,
      messagesByConversation: {
        ...state.messagesByConversation,
        [conversationId]: roomMessages.map((msg) =>
          msg.messageId === messageId ? { ...msg, status: 'SENT_SERVER' } : msg,
        ),
      },
    };
    emitChange();
  }, 450);

  pendingTimers.add(timer);
}

export function useMockChatStore() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
