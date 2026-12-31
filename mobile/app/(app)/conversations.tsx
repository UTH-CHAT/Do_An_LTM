import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { AppBottomTabBar } from '@/components';
import { useAuth } from '@/modules/auth';
import { ConversationListScreen, useRealtimeChat } from '@/modules/chat';

/**
 * Route màn hình chính / danh sách hội thoại (`W2-AND-04` / `W3-IOS-02`).
 * - Hiển thị tên người dùng đang đăng nhập (xác nhận lại qua `GET /api/v1/users/me`).
 * - Truy cập màn hình cá nhân (`/(app)/profile`, `W3-AND-04`) qua thanh tab dưới cùng.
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
    <View style={styles.container}>
      <View style={styles.content}>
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
          onCreateGroup={() => router.push('/(app)/create-group')}
          onNewDirectChat={() => router.push('/(app)/new-direct-chat')}
          onSelectConversation={(conversation) => {
            markConversationRead(conversation.id);
            router.push({
              pathname: '/(app)/chat/[id]',
              params: { id: conversation.id },
            });
          }}
        />
      </View>
      <AppBottomTabBar activeTab="conversations" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    flex: 1,
  },
});