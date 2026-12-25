import { useMemo, useState, type ReactNode } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppInput, Avatar } from '@/components';
import { colors, radius, spacing, typography } from '@/theme';
import type { ConversationSummary } from '@/types/contracts';

import { formatMessageTime, getConversationSubtitle } from './mockData';

export interface ConversationListScreenProps {
  conversations: ConversationSummary[];
  onSelectConversation: (conversation: ConversationSummary) => void;
  onBack?: () => void;
  subtitle?: string;
  headerRight?: ReactNode;
}

/**
 * Màn hình danh sách hội thoại mẫu (W2-IOS-03 — Nhóm 11).
 * Hiển thị phòng 101 (1–1 giữa A và B) và phòng 103 (nhóm A, B, C) dùng component chung từ `@/components`.
 */
export function ConversationListScreen({
  conversations,
  onSelectConversation,
  onBack,
  subtitle,
  headerRight,
}: ConversationListScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredConversations = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    if (!keyword) return conversations;
    return conversations.filter((item) => {
      return (
        item.id.toLowerCase().includes(keyword) ||
        item.name.toLowerCase().includes(keyword) ||
        (item.lastMessagePreview ?? '').toLowerCase().includes(keyword)
      );
    });
  }, [conversations, searchQuery]);

  function renderConversationItem({ item }: { item: ConversationSummary }) {
    const unreadCount = item.unreadCount ?? 0;

    return (
      <Pressable
        testID={`conversation-item-${item.id}`}
        accessibilityRole="button"
        onPress={() => onSelectConversation(item)}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      >
        <Avatar name={item.name} size={48} />

        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <View style={styles.titleWrap}>
              <Text style={styles.conversationName} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={[styles.typeBadge, item.isGroup ? styles.groupBadge : styles.directBadge]}>
                <Text style={styles.typeBadgeText}>{item.isGroup ? 'Nhóm' : '1–1'}</Text>
              </View>
            </View>
            <Text style={styles.timeText}>{formatMessageTime(item.lastMessageAt)}</Text>
          </View>

          <Text style={styles.roomMeta}>{getConversationSubtitle(item)}</Text>

          <View style={styles.rowBottom}>
            <Text style={styles.previewText} numberOfLines={1}>
              {item.lastMessagePreview ?? 'Chưa có tin nhắn'}
            </Text>
            {unreadCount > 0 ? (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadText}>
                  {unreadCount > 99 ? '99+' : String(unreadCount)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            {onBack ? (
              <Pressable
                testID="conversations-back-button"
                accessibilityRole="button"
                onPress={onBack}
                style={({ pressed }) => [styles.backButton, pressed && styles.rowPressed]}
              >
                <Text style={styles.backText}>←</Text>
              </Pressable>
            ) : null}
            <View style={styles.headerTitleWrap}>
              <Text style={styles.headerTitle}>Hội thoại</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {subtitle ?? 'Dữ liệu mẫu Tuần 2 · Phòng 101 & 103'}
              </Text>
            </View>
            {headerRight}
          </View>

          <AppInput
            testID="conversations-search-input"
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm theo tên phòng hoặc mã (101, 103)..."
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        <FlatList
          testID="conversations-list"
          data={filteredConversations}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          renderItem={renderConversationItem}
          contentContainerStyle={
            filteredConversations.length === 0 ? styles.emptyContainer : styles.listContent
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>Không tìm thấy hội thoại</Text>
              <Text style={styles.emptySubtitle}>
                Thử tìm với từ khóa &ldquo;101&rdquo; hoặc &ldquo;103&rdquo;.
              </Text>
            </View>
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  container: {
    flex: 1,
    minHeight: 0,
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  backText: {
    fontSize: typography.title,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  listContent: {
    paddingVertical: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  rowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  conversationName: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  typeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  groupBadge: {
    backgroundColor: '#EEF2FF',
    borderColor: '#C7D2FE',
  },
  directBadge: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
  },
  typeBadgeText: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: colors.primary,
  },
  timeText: {
    fontSize: typography.caption,
    color: colors.textSecondary,
  },
  roomMeta: {
    fontSize: typography.caption,
    color: colors.textSecondary,
  },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: 2,
  },
  previewText: {
    flex: 1,
    fontSize: typography.body,
    color: colors.textSecondary,
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: {
    fontSize: typography.caption,
    fontWeight: '700',
    color: colors.textInverse,
  },
  separator: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: 76,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyBox: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  emptyTitle: {
    fontSize: typography.heading,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
