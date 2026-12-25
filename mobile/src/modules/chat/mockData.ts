import type { ChatMessageItem, ConversationSummary } from '@/types/contracts';

export const MOCK_CURRENT_USER = {
  id: 'user-a',
  displayName: 'Tài khoản A',
} as const;

export const MOCK_CONVERSATIONS: ConversationSummary[] = [
  {
    id: '101',
    name: 'Tài khoản B',
    isGroup: false,
    lastMessagePreview: 'Ừ, chiều nay mình test gửi tin tiếng Việt với emoji nhé! 🚀',
    lastMessageAt: '2026-12-24T08:31:00.000Z',
    unreadCount: 1,
  },
  {
    id: '103',
    name: 'Nhóm A, B, C',
    isGroup: true,
    lastMessagePreview: 'Tài khoản C: Đã thấy phòng 103 rồi mọi người ơi 👍',
    lastMessageAt: '2026-12-24T09:15:00.000Z',
    unreadCount: 2,
  },
];

export const MOCK_MESSAGES_BY_CONVERSATION: Record<string, ChatMessageItem[]> = {
  '101': [
    {
      messageId: 'm-101-1',
      conversationId: '101',
      senderId: 'user-b',
      senderName: 'Tài khoản B',
      text: 'Chào A! Phòng 101 là hội thoại 1–1 mẫu cho tuần 2 nhé.',
      sentAt: '2026-12-24T08:28:00.000Z',
      status: 'SENT_SERVER',
      isOwn: false,
    },
    {
      messageId: 'm-101-2',
      conversationId: '101',
      senderId: MOCK_CURRENT_USER.id,
      senderName: MOCK_CURRENT_USER.displayName,
      text: 'Ok B, mình đang kiểm tra giao diện màn hình chat trên iOS.',
      sentAt: '2026-12-24T08:30:00.000Z',
      status: 'SENT_SERVER',
      isOwn: true,
    },
    {
      messageId: 'm-101-3',
      conversationId: '101',
      senderId: 'user-b',
      senderName: 'Tài khoản B',
      text: 'Ừ, chiều nay mình test gửi tin tiếng Việt với emoji nhé! 🚀',
      sentAt: '2026-12-24T08:31:00.000Z',
      status: 'SENT_SERVER',
      isOwn: false,
    },
  ],
  '103': [
    {
      messageId: 'm-103-1',
      conversationId: '103',
      senderId: MOCK_CURRENT_USER.id,
      senderName: MOCK_CURRENT_USER.displayName,
      text: 'Chào cả nhóm UTH 👋 Đây là phòng chat nhóm 103 (A, B, C).',
      sentAt: '2026-12-24T09:05:00.000Z',
      status: 'SENT_SERVER',
      isOwn: true,
    },
    {
      messageId: 'm-103-2',
      conversationId: '103',
      senderId: 'user-b',
      senderName: 'Tài khoản B',
      text: 'Mình vào rồi nha, bong bóng tin nhắn hiển thị rõ.',
      sentAt: '2026-12-24T09:10:00.000Z',
      status: 'SENT_SERVER',
      isOwn: false,
    },
    {
      messageId: 'm-103-3',
      conversationId: '103',
      senderId: 'user-c',
      senderName: 'Tài khoản C',
      text: 'Đã thấy phòng 103 rồi mọi người ơi 👍',
      sentAt: '2026-12-24T09:15:00.000Z',
      status: 'SENT_SERVER',
      isOwn: false,
    },
  ],
};

export function formatMessageTime(isoString?: string): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function getConversationSubtitle(conversation: ConversationSummary): string {
  return conversation.isGroup
    ? `Phòng ${conversation.id} · Nhóm`
    : `Phòng ${conversation.id} · Chat 1–1`;
}
