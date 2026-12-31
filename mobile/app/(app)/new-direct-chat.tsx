import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { getAccessToken } from '@/modules/auth';
import {
  NewDirectChatScreen,
  useRealtimeChat,
  type ApiConversationItem,
} from '@/modules/chat';

export default function NewDirectChatRoute() {
  const router = useRouter();
  const { refreshConversations } = useRealtimeChat();
  const bearerToken = getAccessToken() ?? '';

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(app)/conversations');
    }
  }, [router]);

  const handleOpenConversation = useCallback(
    (conversation: ApiConversationItem) => {
      void refreshConversations();
      router.replace({
        pathname: '/(app)/chat/[id]',
        params: { id: conversation.id },
      });
    },
    [refreshConversations, router],
  );

  return (
    <NewDirectChatScreen
      bearerToken={bearerToken}
      onBack={handleBack}
      onOpenConversation={handleOpenConversation}
    />
  );
}