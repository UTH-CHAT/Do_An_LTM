import { useRouter } from 'expo-router';

import {
  ConversationListScreen,
  markConversationRead,
  useMockChatStore,
} from '@/modules/chat';

/**
 * Route danh sách hội thoại mẫu (W2-IOS-03 — Nhóm 11).
 * Hiển thị phòng 101 (1–1 giữa A và B) và phòng 103 (nhóm A, B, C).
 */
export default function ConversationsRoute() {
  const router = useRouter();
  const { conversations } = useMockChatStore();

  return (
    <ConversationListScreen
      conversations={conversations}
      onBack={() => router.back()}
      onSelectConversation={(conversation) => {
        markConversationRead(conversation.id);
        router.push({
          pathname: '/(app)/chat/[id]',
          params: { id: conversation.id },
        });
      }}
    />
  );
}
