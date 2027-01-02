import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { ActivityIndicator, BackHandler, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components';
import {
  ChatScreen,
  INITIAL_HISTORY_STATE,
  UTH_ROBOT_LOGO,
  chatPalette,
  useRealtimeChat,
} from '@/modules/chat';
import { spacing, typography } from '@/theme';

/**
 * Route màn hình chat realtime theo ID phòng (`W2-IOS-03` / `W3-IOS-02`).
 * Tải lịch sử tin nhắn phân trang từ `GET /api/v1/conversations/{id}/messages` và nối STOMP 1.2.
 */
export default function ChatRoomRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const conversationId = Array.isArray(params.id) ? params.id[0] : params.id;

  const {
    status,
    statusError,
    isOffline,
    conversations,
    conversationsLoading,
    messagesByConversation,
    missedCallsByConversation,
    historyByConversation,
    memberCountByConversation,
    messageErrors,
    draftsByConversation,
    setDraft,
    sendMessage,
    retryMessage,
    loadOlderMessages,
    retryHistory,
    markConversationRead,
    setActiveConversation,
    reconnect,
  } = useRealtimeChat();

  const conversation = conversations.find((item) => item.id === conversationId);

  const handleBackToList = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(app)/conversations');
    }
  }, [router]);

  // W3-AND-06: Ở khung chat, nút Back của Android luôn quay về danh sách hội thoại.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        handleBackToList();
        return true;
      });
      return () => subscription.remove();
    }, [handleBackToList]),
  );

  useEffect(() => {
    setActiveConversation(conversationId ?? null);
    if (conversationId) {
      markConversationRead(conversationId);
    }
    return () => {
      setActiveConversation(null);
    };
  }, [conversationId, markConversationRead, setActiveConversation]);

  if (!conversation && conversationsLoading) {
    return (
      <SafeAreaView style={styles.notFoundSafe} edges={['top', 'right', 'bottom', 'left']}>
        <View style={styles.notFoundContainer}>
          <ActivityIndicator size="large" color={chatPalette.primary} />
          <Text style={styles.notFoundSubtitle}>Đang tải hội thoại...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!conversation) {
    return (
      <SafeAreaView style={styles.notFoundSafe} edges={['top', 'right', 'bottom', 'left']}>
        <View style={styles.notFoundContainer}>
          <Image source={UTH_ROBOT_LOGO} style={styles.notFoundLogo} resizeMode="contain" />
          <Text style={styles.notFoundTitle}>Không tìm thấy hội thoại</Text>
          <Text style={styles.notFoundSubtitle}>
            Mã phòng &ldquo;{conversationId ?? ''}&rdquo; không thuộc danh sách hội thoại của bạn.
          </Text>
          <AppButton
            title="Quay lại danh sách"
            variant="secondary"
            onPress={handleBackToList}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <ChatScreen
      key={conversation.id}
      conversation={conversation}
      memberCount={memberCountByConversation[conversation.id]}
      messages={messagesByConversation[conversation.id] ?? []}
      missedCalls={missedCallsByConversation[conversation.id]}
      realtimeStatus={status}
      realtimeError={statusError}
      isOffline={isOffline}
      history={historyByConversation[conversation.id] ?? INITIAL_HISTORY_STATE}
      messageErrors={messageErrors}
      onBack={handleBackToList}
      onOpenGroupDetails={
        conversation.isGroup
          ? () =>
              router.push({
                pathname: '/(app)/group/[id]',
                params: { id: conversation.id },
              })
          : undefined
      }
      draft={draftsByConversation[conversation.id] ?? ''}
      onDraftChange={(text) => setDraft(conversation.id, text)}
      onSendMessage={(text) => sendMessage(conversation.id, text)}
      onRetryMessage={(messageId) => retryMessage(conversation.id, messageId)}
      onLoadOlder={() => loadOlderMessages(conversation.id)}
      onRetryHistory={() => retryHistory(conversation.id)}
      onReconnect={reconnect}
    />
  );
}

const styles = StyleSheet.create({
  notFoundSafe: {
    flex: 1,
    backgroundColor: chatPalette.canvas,
  },
  notFoundContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  notFoundLogo: {
    width: 84,
    height: 77,
  },
  notFoundTitle: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  notFoundSubtitle: {
    fontSize: typography.body,
    color: chatPalette.inkSecondary,
    textAlign: 'center',
  },
});
