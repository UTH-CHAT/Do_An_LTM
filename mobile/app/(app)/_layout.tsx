import { Redirect, Stack, usePathname, useRouter } from 'expo-router';

import { useAuth } from '@/modules/auth';
import {
  InAppNotificationBanner,
  RealtimeChatProvider,
  useRealtimeChat,
} from '@/modules/chat';

function InAppNotificationOverlay() {
  const router = useRouter();
  const pathname = usePathname();
  const { activeNotification, dismissNotification, markConversationRead } = useRealtimeChat();

  function handleOpenConversation(conversationId: string) {
    dismissNotification();
    markConversationRead(conversationId);

    const target = {
      pathname: '/(app)/chat/[id]' as const,
      params: { id: conversationId },
    };

    // Nếu đang ở trong phòng chat khác (vd 103 -> 101), dùng replace để unmount phòng cũ sạch sẽ
    // và nút Back quay thẳng về danh sách hội thoại.
    if (pathname.startsWith('/chat/')) {
      router.replace(target);
    } else {
      router.push(target);
    }
  }

  return (
    <InAppNotificationBanner
      notification={activeNotification}
      onPress={handleOpenConversation}
      onDismiss={dismissNotification}
    />
  );
}

/**
 * Bảo vệ nhóm route sau đăng nhập (W2-AND-04), giữ kết nối WebSocket STOMP 1.2 (W2-IOS-04),
 * và hiển thị thông báo trong app khi có tin mới ở phòng khác (W3-AND-02).
 * Khi đăng xuất (`isAuthenticated === false`), `RealtimeChatProvider` bị unmount để ngắt socket và xóa tin RAM.
 */
export default function AppLayout() {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <RealtimeChatProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen
          name="conversations"
          options={{ gestureEnabled: false, animation: 'none' }}
        />
        <Stack.Screen
          name="contacts"
          options={{ gestureEnabled: false, animation: 'none' }}
        />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="group/[id]" />
        <Stack.Screen name="create-group" />
        <Stack.Screen name="new-direct-chat" />
        <Stack.Screen
          name="profile"
          options={{ gestureEnabled: false, animation: 'none' }}
        />
      </Stack>
      <InAppNotificationOverlay />
    </RealtimeChatProvider>
  );
}