import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { BackHandler, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components';
import {
  ChatScreen,
  UTH_ROBOT_LOGO,
  chatPalette,
  useRealtimeChat,
} from '@/modules/chat';
import { spacing, typography } from '@/theme';

/**
 * Route màn hình chat realtime theo ID phòng (W2-IOS-03 / W2-IOS-04).
 * Hỗ trợ phòng 101 (1–1) và phòng 103 (nhóm A, B, C) qua WebSocket STOMP 1.2.
 */
export default function ChatRoomRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const conversationId = Array.isArray(params.id) ? params.id[0] : params.id;

  const {
    status,
    statusError,
    conversations,
    messagesByConversation,
    messageErrors,
    sendMessage,
    retryMessage,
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

  if (!conversation) {
    return (
      <SafeAreaView style={styles.notFoundSafe} edges={['top', 'right', 'bottom', 'left']}>
        <View style={styles.notFoundContainer}>
          <Image source={UTH_ROBOT_LOGO} style={styles.notFoundLogo} resizeMode="contain" />
          <Text style={styles.notFoundTitle}>Không tìm thấy hội thoại</Text>
          <Text style={styles.notFoundSubtitle}>
            Mã phòng &ldquo;{conversationId ?? ''}&rdquo; không thuộc danh sách phòng hiện có (101, 103).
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
      conversation={conversation}
      messages={messagesByConversation[conversation.id] ?? []}
      realtimeStatus={status}
      realtimeError={statusError}
      messageErrors={messageErrors}
      onBack={handleBackToList}
      onSendMessage={(text) => sendMessage(conversation.id, text)}
      onRetryMessage={(messageId) => retryMessage(conversation.id, messageId)}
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
