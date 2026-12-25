import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components';
import {
  ChatScreen,
  UTH_ROBOT_LOGO,
  chatPalette,
  markConversationRead,
  sendMockMessage,
  useMockChatStore,
} from '@/modules/chat';
import { spacing, typography } from '@/theme';

/**
 * Route màn hình chat mẫu theo ID phòng (W2-IOS-03 — Nhóm 11).
 * Hỗ trợ phòng 101 (1–1) và phòng 103 (nhóm A, B, C) với dữ liệu mẫu.
 */
export default function ChatRoomRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const conversationId = Array.isArray(params.id) ? params.id[0] : params.id;

  const { conversations, messagesByConversation } = useMockChatStore();
  const conversation = conversations.find((item) => item.id === conversationId);

  useEffect(() => {
    if (conversationId) {
      markConversationRead(conversationId);
    }
  }, [conversationId]);

  if (!conversation) {
    return (
      <SafeAreaView style={styles.notFoundSafe} edges={['top', 'right', 'bottom', 'left']}>
        <View style={styles.notFoundContainer}>
          <Image source={UTH_ROBOT_LOGO} style={styles.notFoundLogo} resizeMode="contain" />
          <Text style={styles.notFoundTitle}>Không tìm thấy hội thoại</Text>
          <Text style={styles.notFoundSubtitle}>
            Mã phòng &ldquo;{conversationId ?? ''}&rdquo; chưa có trong dữ liệu mẫu Tuần 2 (101, 103).
          </Text>
          <AppButton
            title="Quay lại danh sách"
            variant="secondary"
            onPress={() => router.back()}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <ChatScreen
      conversation={conversation}
      messages={messagesByConversation[conversation.id] ?? []}
      onBack={() => router.back()}
      onSendMessage={(text) => sendMockMessage(conversation.id, text)}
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
