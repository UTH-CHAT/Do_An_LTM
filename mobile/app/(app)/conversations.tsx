import { useCallback, useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { Avatar } from '@/components';
import { useAuth } from '@/modules/auth';
import {
  ConversationListScreen,
  useRealtimeChat,
} from '@/modules/chat';

/**
 * Route màn hình chính / danh sách hội thoại (`W2-AND-04` / `W3-IOS-02`).
 * - Hiển thị tên người dùng đang đăng nhập (xác nhận lại qua `GET /api/v1/users/me`).
 * - Nút avatar góc phải mở màn hình cá nhân (`/(app)/profile`, `W3-AND-04`) để xem thông tin và đăng xuất.
 * - Lấy danh sách phòng chat từ `GET /api/v1/conversations` và đồng bộ realtime STOMP 1.2.
 */
export default function ConversationsRoute() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const {
    status,
    statusError,
    isOffline,
    conversations,
    conversationsLoading,
    conversationsError,
    refreshConversations,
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

  const subtitle = user ? `${user.displayName} (${user.identifier})` : 'UTH CHAT';

  return (
    <ConversationListScreen
      conversations={conversations}
      subtitle={subtitle}
      realtimeStatus={status}
      realtimeError={statusError}
      isOffline={isOffline}
      loading={conversationsLoading && conversations.length === 0}
      refreshing={conversationsLoading && conversations.length > 0}
      error={conversationsError}
      onRefresh={() => {
        void refreshConversations();
      }}
      onRetry={() => {
        void refreshConversations();
      }}
      onReconnect={reconnect}
      headerRight={
        <Pressable
          testID="profile-button"
          accessibilityRole="button"
          accessibilityLabel="Mở hồ sơ cá nhân"
          accessibilityHint="Xem thông tin tài khoản và đăng xuất"
          onPress={() => router.push('/(app)/profile')}
          style={({ pressed }) => [styles.profileButton, pressed && styles.profileButtonPressed]}
        >
          <Avatar name={user?.displayName ?? '?'} size={38} />
        </Pressable>
      }
      onCreateGroup={() => router.push('/(app)/create-group')}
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

const styles = StyleSheet.create({
  profileButton: {
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#C5DCD9',
    padding: 1,
    backgroundColor: '#FFFFFF',
  },
  profileButtonPressed: {
    opacity: 0.78,
  },
});