import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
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

import { AppInput, Avatar, MessageBubble } from '@/components';
import { radius, spacing, typography } from '@/theme';
import type { ChatMessageItem, ConversationSummary } from '@/types/contracts';

import { UTH_ROBOT_LOGO, chatPalette } from './chatTheme';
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
            accessibilityLabel="Quay lại danh sách hội thoại"
            onPress={onBack}
            style={({ pressed }) => [styles.backButton, pressed && styles.backPressed]}
          >
            <Ionicons name="chevron-back" size={22} color={chatPalette.ink} />
          </Pressable>

          <Avatar name={conversation.name} size={42} isOnline={!conversation.isGroup} />

          <View style={styles.headerMeta}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {conversation.name}
            </Text>
            <View style={styles.statusRow}>
              {!conversation.isGroup ? <View style={styles.onlineDot} /> : null}
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {conversation.isGroup
                  ? `${getConversationSubtitle(conversation)} · 3 thành viên`
                  : `Phòng ${conversation.id} · Đang hoạt động`}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.mockNotice}>
          <Text style={styles.mockNoticeText}>
            Dữ liệu mẫu Tuần 2 · Tin gửi lưu cục bộ (chưa nối WebSocket)
          </Text>
        </View>

        <View style={styles.chatBody}>
          <View pointerEvents="none" style={styles.watermarkLayer}>
            <Image source={UTH_ROBOT_LOGO} style={styles.watermarkImage} resizeMode="contain" />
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
                <Image source={UTH_ROBOT_LOGO} style={styles.emptyLogo} resizeMode="contain" />
                <Text style={styles.emptyText}>Chưa có tin nhắn trong phòng {conversation.id}.</Text>
              </View>
            }
          />
        </View>

        <View style={styles.composer}>
          <View style={styles.inputWrap}>
            <AppInput
              testID="chat-message-input"
              value={draft}
              onChangeText={setDraft}
              placeholder="Nhập tin nhắn tiếng Việt hoặc emoji..."
              placeholderTextColor={chatPalette.inkMuted}
              returnKeyType="send"
              onSubmitEditing={handleSend}
              blurOnSubmit={false}
              style={styles.composerInput}
            />
          </View>
          <Pressable
            testID="chat-send-button"
            accessibilityRole="button"
            accessibilityLabel="Gửi tin nhắn"
            disabled={!canSend}
            onPress={handleSend}
            style={({ pressed }) => [
              styles.sendButton,
              !canSend && styles.sendButtonDisabled,
              pressed && canSend && styles.sendButtonPressed,
            ]}
          >
            <Ionicons
              name="send"
              size={18}
              color={chatPalette.textInverse}
              style={styles.sendIcon}
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: chatPalette.surface,
  },
  flex: {
    flex: 1,
    minHeight: 0,
    backgroundColor: chatPalette.canvas,
  },
  chatBody: {
    flex: 1,
    minHeight: 0,
    backgroundColor: chatPalette.canvas,
    position: 'relative',
  },
  watermarkLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watermarkImage: {
    width: 184,
    height: 168,
    opacity: 0.09,
  },
  messageList: {
    flex: 1,
    minHeight: 0,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flexShrink: 0,
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: chatPalette.border,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: chatPalette.surfaceTint,
  },
  backPressed: {
    opacity: 0.72,
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.online,
  },
  headerSubtitle: {
    fontSize: typography.caption,
    color: chatPalette.inkSecondary,
    flexShrink: 1,
  },
  mockNotice: {
    flexShrink: 0,
    backgroundColor: chatPalette.surfaceTint,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: chatPalette.border,
  },
  mockNoticeText: {
    fontSize: typography.caption,
    color: chatPalette.directText,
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
    gap: spacing.sm,
  },
  emptyLogo: {
    width: 72,
    height: 66,
    opacity: 0.7,
  },
  emptyText: {
    fontSize: typography.body,
    color: chatPalette.inkSecondary,
    textAlign: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: chatPalette.border,
  },
  inputWrap: {
    flex: 1,
    minWidth: 0,
  },
  composerInput: {
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: chatPalette.canvas,
    borderColor: chatPalette.border,
    paddingHorizontal: spacing.lg,
    color: chatPalette.ink,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: chatPalette.primaryDisabled,
  },
  sendButtonPressed: {
    backgroundColor: chatPalette.primaryDeep,
  },
  sendIcon: {
    marginLeft: 2,
  },
});
