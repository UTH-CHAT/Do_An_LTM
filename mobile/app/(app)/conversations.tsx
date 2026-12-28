import { useCallback, useEffect } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { AppButton } from '@/components';
import { useAuth } from '@/modules/auth';
import {
  ConversationListScreen,
  useRealtimeChat,
} from '@/modules/chat';

/**
 * Route màn hình chính / danh sách hội thoại (W2-AND-04 / W2-IOS-03 / W2-IOS-04).
 * - Hiển thị tên người dùng đang đăng nhập (xác nhận lại qua `GET /api/v1/users/me`).
 * - Nút Đăng xuất xóa sạch token (RAM + SecureStore), ngắt WebSocket và quay về `/(auth)/login`.
 * - Hiển thị phòng 101 (1–1 giữa A và B) và phòng 103 (nhóm A, B, C) nối WebSocket thật.
 */
export default function ConversationsRoute() {
  const router = useRouter();
  const { user, isLoggingOut, logout, refreshUser } = useAuth();
  const {
    status,
    statusError,
    conversations,
    markConversationRead,
    reconnect,
  } = useRealtimeChat();

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  // W3-AND-06: Ở màn hình danh sách hội thoại, chặn nút Back của Android
  // để không bao giờ quay lại màn hình đăng nhập.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => subscription.remove();
    }, []),
  );

  async function handleLogout() {
    await logout();
    router.replace('/(auth)/login');
  }

  const subtitle = user
    ? `${user.displayName} (${user.identifier})`
    : 'UTH CHAT · Phòng 101 & 103';

  return (
    <ConversationListScreen
      conversations={conversations}
      subtitle={subtitle}
      realtimeStatus={status}
      realtimeError={statusError}
      onReconnect={reconnect}
      headerRight={
        <AppButton
          testID="logout-button"
          title="Đăng xuất"
          variant="danger"
          loading={isLoggingOut}
          onPress={handleLogout}
        />
      }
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
