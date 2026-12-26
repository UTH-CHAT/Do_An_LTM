import { useEffect } from 'react';
import { useRouter } from 'expo-router';

import { AppButton } from '@/components';
import { useAuth } from '@/modules/auth';
import {
  ConversationListScreen,
  markConversationRead,
  useMockChatStore,
} from '@/modules/chat';

/**
 * Route màn hình chính / danh sách hội thoại (W2-AND-04 / W2-IOS-03).
 * - Hiển thị tên người dùng đang đăng nhập (xác nhận lại qua `GET /api/v1/users/me`).
 * - Nút Đăng xuất xóa sạch token (RAM + SecureStore), gọi `/auth/logout` và quay về `/(auth)/login`.
 * - Hiển thị phòng 101 (1–1 giữa A và B) và phòng 103 (nhóm A, B, C).
 */
export default function ConversationsRoute() {
  const router = useRouter();
  const { user, isLoggingOut, logout, refreshUser } = useAuth();
  const { conversations } = useMockChatStore();

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  async function handleLogout() {
    await logout();
    router.replace('/(auth)/login');
  }

  const subtitle = user
    ? `${user.displayName} (${user.identifier})`
    : 'Dữ liệu mẫu Tuần 2 · Phòng 101 & 103';

  return (
    <ConversationListScreen
      conversations={conversations}
      subtitle={subtitle}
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
