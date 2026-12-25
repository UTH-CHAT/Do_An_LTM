import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
  const listHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const shouldStickToBottomRef = useRef(true);
  const forceBottomOnNextResizeRef = useRef(true);
  const prevScrollYRef = useRef(0);
  const prevMessageCountRef = useRef(messages.length);
  const scrollFrameRef = useRef<number | null>(null);

  const canSend = draft.trim().length > 0;

  const scrollToBottom = useCallback((animated: boolean) => {
    const list = listRef.current;
    if (!list) return;

    const contentHeight = contentHeightRef.current;
    const listHeight = listHeightRef.current;

    if (contentHeight > 0 && listHeight > 0) {
      const targetOffset = Math.max(0, contentHeight - listHeight);
      list.scrollToOffset({ offset: targetOffset, animated });
      return;
    }

    list.scrollToEnd({ animated });
  }, []);

  const scheduleScrollToBottom = useCallback(() => {
    scrollToBottom(false);

    if (scrollFrameRef.current !== null) {
      cancelAnimationFrame(scrollFrameRef.current);
    }

    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      if (shouldStickToBottomRef.current || forceBottomOnNextResizeRef.current) {
        scrollToBottom(false);
      }
    });
  }, [scrollToBottom]);

  useEffect(() => {
    return () => {
      if (scrollFrameRef.current !== null) {
        cancelAnimationFrame(scrollFrameRef.current);
      }
    };
  }, []);

  useEffect(() => {
    shouldStickToBottomRef.current = true;
    forceBottomOnNextResizeRef.current = true;
    prevScrollYRef.current = 0;
    scheduleScrollToBottom();
  }, [conversation.id, scheduleScrollToBottom]);

  useEffect(() => {
    if (messages.length > prevMessageCountRef.current) {
      const lastMessage = messages[messages.length - 1];
      if (shouldStickToBottomRef.current || lastMessage?.isOwn) {
        shouldStickToBottomRef.current = true;
        forceBottomOnNextResizeRef.current = true;
        scheduleScrollToBottom();
      }
    }
    prevMessageCountRef.current = messages.length;
  }, [messages, scheduleScrollToBottom]);

  function handleSend() {
    const text = draft.trim();
    if (!text) return;
    shouldStickToBottomRef.current = true;
    forceBottomOnNextResizeRef.current = true;
    setDraft('');
    onSendMessage(text);
  }

  function handleListLayout(event: LayoutChangeEvent) {
    const nextHeight = event.nativeEvent.layout.height;
    if (nextHeight <= 0) return;

    const prevHeight = listHeightRef.current;
    listHeightRef.current = nextHeight;

    if (
      (shouldStickToBottomRef.current || forceBottomOnNextResizeRef.current) &&
      nextHeight !== prevHeight
    ) {
      scheduleScrollToBottom();
    }
  }

  function handleContentSizeChange(_width: number, height: number) {
    contentHeightRef.current = height;

    if (shouldStickToBottomRef.current || forceBottomOnNextResizeRef.current) {
      shouldStickToBottomRef.current = true;
      forceBottomOnNextResizeRef.current = false;
      scheduleScrollToBottom();
    }
  }

  function handleScrollBeginDrag() {
    forceBottomOnNextResizeRef.current = false;
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;

    if (layoutMeasurement.height > 0) {
      listHeightRef.current = layoutMeasurement.height;
    }
    if (contentSize.height > 0) {
      contentHeightRef.current = contentSize.height;
    }

    if (contentOffset.y < prevScrollYRef.current - 2) {
      forceBottomOnNextResizeRef.current = false;
    }
    prevScrollYRef.current = contentOffset.y;

    const maxOffset = Math.max(0, contentSize.height - layoutMeasurement.height);
    const distanceFromBottom = maxOffset - contentOffset.y;

    if (!forceBottomOnNextResizeRef.current) {
      shouldStickToBottomRef.current = distanceFromBottom <= 48;
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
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
          style={styles.messageList}
          data={messages}
          keyExtractor={(item) => item.messageId}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          contentContainerStyle={
            messages.length === 0 ? styles.emptyContainer : styles.messagesContent
          }
          onLayout={handleListLayout}
          onContentSizeChange={handleContentSizeChange}
          onScroll={handleScroll}
          onScrollBeginDrag={handleScrollBeginDrag}
          ListFooterComponent={messages.length > 0 ? <View style={styles.listFooter} /> : undefined}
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
    minHeight: 0,
    backgroundColor: colors.background,
  },
  messageList: {
    flex: 1,
    minHeight: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flexShrink: 0,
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
    flexShrink: 0,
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
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  listFooter: {
    height: spacing.md,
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
    flexShrink: 0,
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
