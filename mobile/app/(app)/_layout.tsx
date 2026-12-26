import { Redirect, Stack } from 'expo-router';

import { useAuth } from '@/modules/auth';
import { RealtimeChatProvider } from '@/modules/chat';

/**
 * Bảo vệ nhóm route sau đăng nhập (W2-AND-04) và giữ kết nối WebSocket STOMP 1.2 (W2-IOS-04).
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
        <Stack.Screen name="conversations" />
        <Stack.Screen name="chat/[id]" />
      </Stack>
    </RealtimeChatProvider>
  );
}
