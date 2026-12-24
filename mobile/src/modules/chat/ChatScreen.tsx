import { useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AppButton, AppInput, Avatar, MessageBubble } from '@/components';
import { colors, radius, spacing, typography } from '@/theme';
import type { ChatMessageItem, ConversationSummary } from '@/types/contracts';

import { formatMessageTime, getConversationSubtitle } from './mockData';

export interface ChatScreenProps {
  conversation: ConversationSummary;
  messages: ChatMessageItem[];
  onSendMessage: (text: string) => void;
  onBack: () => void;
}

/**
 * Màn hình chat mẫu (W2-IOS-03 — Nhóm 11).
 * Sử dụng `Avatar`, `MessageBubble`, `AppInput`, `AppButton` từ `@/components` (W2-IOS-02).
 * Hiện gửi tin ở dữ liệu mẫu (local state) để demo giao diện trước khi nối WebSocket (`W2-IOS-04`).
 */
export function ChatScreen({
  conversation,
  messages,
  onSendMessage,
  onBack,
}: ChatScreenProps) {
  const [draft, setDraft] = useState('');
  const listRef = useRef<FlatList<ChatMessageItem>>(null);

  const canSend = draft.trim().length > 0;

  function handleSend() {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    onSendMessage(text);
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated: true });
    });
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <View style={styles.header}>
          <Pressable
            testID="chat-back-button"
            accessibilityRole="button"
            onPress={onBack}
            style={({ pressed }) => [styles.backButton, pressed && styles.backPressed]}
          >
            <Text style={styles.backText}>←</Text>
          </Pressable>

          <Avatar name={conversation.name} size={40} />

          <View style={styles.headerMeta}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {conversation.name}
            </Text>
            <Text style={styles.headerSubtitle}>{getConversationSubtitle(conversation)}</Text>
          </View>
        </View>

        <View style={styles.mockNotice}>
          <Text style={styles.mockNoticeText}>
            Chế độ dữ liệu mẫu · Tin gửi chỉ lưu cục bộ (chưa nối WebSocket W2-IOS-04)
          </Text>
        </View>

        <FlatList
          ref={listRef}
          testID="chat-messages-list"
          data={messages}
          keyExtractor={(item) => item.messageId}
          contentContainerStyle={
            messages.length === 0 ? styles.emptyContainer : styles.messagesContent
          }
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item }) => (
            <MessageBubble
              text={item.text}
              isOwn={item.isOwn}
              senderName={conversation.isGroup ? item.senderName : undefined}
              sentAtLabel={formatMessageTime(item.sentAt)}
              status={item.isOwn ? item.status : undefined}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>Chưa có tin nhắn trong phòng {conversation.id}.</Text>
            </View>
          }
        />

        <View style={styles.composer}>
          <View style={styles.inputWrap}>
            <AppInput
              testID="chat-message-input"
              value={draft}
              onChangeText={setDraft}
              placeholder="Nhập tin nhắn tiếng Việt hoặc emoji..."
              returnKeyType="send"
              onSubmitEditing={handleSend}
              blurOnSubmit={false}
            />
          </View>
          <View style={styles.sendWrap}>
            <AppButton
              testID="chat-send-button"
              title="Gửi"
              onPress={handleSend}
              disabled={!canSend}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  backPressed: {
    opacity: 0.75,
  },
  backText: {
    fontSize: typography.title,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  headerMeta: {
    flex: 1,
  },
  headerTitle: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  mockNotice: {
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  mockNoticeText: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  messagesContent: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyBox: {
    alignItems: 'center',
  },
  emptyText: {
    fontSize: typography.body,
    color: colors.textSecondary,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  inputWrap: {
    flex: 1,
  },
  sendWrap: {
    minWidth: 72,
  },
});
