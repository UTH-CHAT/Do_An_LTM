import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton, AppInput, Avatar } from '@/components';
import type { RealtimeStatus } from '@/services/realtime/websocket';
import { radius, spacing, typography } from '@/theme';
import type { ConversationSummary } from '@/types/contracts';

import { UTH_ROBOT_LOGO, chatPalette } from './chatTheme';
import { formatConversationListTime, getConversationSubtitle } from './messageTimeline';

export interface ConversationListScreenProps {
  conversations: ConversationSummary[];
  onSelectConversation: (conversation: ConversationSummary) => void;
  onCreateGroup?: () => void;
  onBack?: () => void;
  subtitle?: string;
  headerRight?: ReactNode;
  realtimeStatus?: RealtimeStatus;
  realtimeError?: string | null;
  onReconnect?: () => void;
  loading?: boolean;
  error?: string | null;
  refreshing?: boolean;
  onRefresh?: () => void;
  onRetry?: () => void;
}

const LIST_STATUS_TEXT: Record<RealtimeStatus, string> = {
  ready: 'Đã kết nối máy chủ chat',
  connecting: 'Đang kết nối tới máy chủ...',
  reconnecting: 'Mất kết nối. Đang kết nối lại...',
  failed: 'Không kết nối được tới máy chủ.',
  'auth-required': 'Phiên đăng nhập đã hết hiệu lực.',
};

/**
 * Màn hình danh sách hội thoại (`W2-IOS-03` / `W3-IOS-02`).
 * Đồng bộ bảng màu Teal / Mint và logo robot UTH từ `dev/web` cùng component chung `W2-IOS-02`.
 */
export function ConversationListScreen({
  conversations,
  onSelectConversation,
  onCreateGroup,
  onBack,
  subtitle,
  headerRight,
  realtimeStatus,
  realtimeError,
  onReconnect,
  loading = false,
  error = null,
  refreshing = false,
  onRefresh,
  onRetry,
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
    const hasUnread = unreadCount > 0;

    return (
      <Pressable
        testID={`conversation-item-${item.id}`}
        accessibilityRole="button"
        onPress={() => onSelectConversation(item)}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      >
        <Avatar name={item.name} size={50} isOnline={!item.isGroup} />

        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <View style={styles.titleWrap}>
              <Text style={styles.conversationName} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={[styles.typeBadge, item.isGroup ? styles.groupBadge : styles.directBadge]}>
                <Text
                  style={[
                    styles.typeBadgeText,
                    item.isGroup ? styles.groupBadgeText : styles.directBadgeText,
                  ]}
                >
                  {item.isGroup ? 'Nhóm' : '1–1'}
                </Text>
              </View>
            </View>
            <Text style={[styles.timeText, hasUnread && styles.timeTextUnread]}>
              {formatConversationListTime(item.lastMessageAt)}
            </Text>
          </View>

          <Text style={styles.roomMeta}>{getConversationSubtitle(item)}</Text>

          <View style={styles.rowBottom}>
            <Text
              style={[styles.previewText, hasUnread && styles.previewTextUnread]}
              numberOfLines={1}
            >
              {item.lastMessagePreview ?? 'Chưa có tin nhắn'}
            </Text>
            {hasUnread ? (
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

  function renderEmptyState() {
    if (loading) {
      return (
        <View testID="conversations-loading" style={styles.emptyBox}>
          <ActivityIndicator size="large" color={chatPalette.primary} />
          <Text style={styles.emptyTitle}>Đang tải danh sách hội thoại...</Text>
        </View>
      );
    }

    if (error) {
      return (
        <View testID="conversations-error" style={styles.emptyBox}>
          <Image source={UTH_ROBOT_LOGO} style={styles.emptyLogo} resizeMode="contain" />
          <Text style={styles.emptyTitle}>Không tải được hội thoại</Text>
          <Text style={styles.emptySubtitle}>{error}</Text>
          {onRetry ? (
            <View style={styles.emptyAction}>
              <AppButton title="Thử lại" variant="secondary" onPress={onRetry} />
            </View>
          ) : null}
        </View>
      );
    }

    if (searchQuery.trim().length > 0) {
      return (
        <View style={styles.emptyBox}>
          <Image source={UTH_ROBOT_LOGO} style={styles.emptyLogo} resizeMode="contain" />
          <Text style={styles.emptyTitle}>Không tìm thấy hội thoại</Text>
          <Text style={styles.emptySubtitle}>Thử tìm với từ khóa khác.</Text>
          <View style={styles.emptyAction}>
            <AppButton
              title="Xóa tìm kiếm"
              variant="secondary"
              onPress={() => setSearchQuery('')}
            />
          </View>
        </View>
      );
    }

    return (
      <View style={styles.emptyBox}>
        <Image source={UTH_ROBOT_LOGO} style={styles.emptyLogo} resizeMode="contain" />
        <Text style={styles.emptyTitle}>Chưa có hội thoại nào</Text>
        <Text style={styles.emptySubtitle}>
          Các phòng chat bạn tham gia sẽ hiển thị tại đây.
        </Text>
      </View>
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
                accessibilityLabel="Quay lại"
                onPress={onBack}
                style={({ pressed }) => [styles.backButton, pressed && styles.buttonPressed]}
              >
                <Ionicons name="chevron-back" size={22} color={chatPalette.ink} />
              </Pressable>
            ) : null}

            <Image source={UTH_ROBOT_LOGO} style={styles.brandLogo} resizeMode="contain" />

            <View style={styles.headerTitleWrap}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                Hội thoại
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {subtitle ?? 'UTH CHAT'}
              </Text>
            </View>
            {onCreateGroup ? (
              <Pressable
                testID="conversations-create-group-button"
                accessibilityRole="button"
                accessibilityLabel="Tạo nhóm mới"
                onPress={onCreateGroup}
                style={({ pressed }) => [styles.backButton, pressed && styles.buttonPressed]}
              >
                <Ionicons name="create-outline" size={20} color={chatPalette.primaryDeep} />
              </Pressable>
            ) : null}
            {headerRight}
          </View>

          <View style={styles.searchBar}>
            <Ionicons name="search" size={18} color={chatPalette.inkSecondary} />
            <View style={styles.searchInputWrap}>
              <AppInput
                testID="conversations-search-input"
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Tìm kiếm hội thoại..."
                placeholderTextColor={chatPalette.inkMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.searchInput}
              />
            </View>
            {searchQuery.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xóa tìm kiếm"
                onPress={() => setSearchQuery('')}
                hitSlop={8}
                style={({ pressed }) => [pressed && styles.buttonPressed]}
              >
                <Ionicons name="close-circle" size={18} color={chatPalette.inkMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {realtimeStatus ? (
          <View
            testID="conversations-realtime-status"
            accessibilityRole="text"
            style={[
              styles.statusBar,
              realtimeStatus === 'ready'
                ? styles.statusReady
                : realtimeStatus === 'failed' || realtimeStatus === 'auth-required'
                  ? styles.statusError
                  : styles.statusWarning,
            ]}
          >
            <View style={styles.statusLeft}>
              <View
                style={[
                  styles.statusDot,
                  realtimeStatus === 'ready'
                    ? styles.dotReady
                    : realtimeStatus === 'failed' || realtimeStatus === 'auth-required'
                      ? styles.dotError
                      : styles.dotWarning,
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  realtimeStatus === 'ready'
                    ? styles.statusTextReady
                    : realtimeStatus === 'failed' || realtimeStatus === 'auth-required'
                      ? styles.statusTextError
                      : styles.statusTextWarning,
                ]}
                numberOfLines={2}
              >
                {realtimeStatus === 'failed' && realtimeError
                  ? realtimeError
                  : LIST_STATUS_TEXT[realtimeStatus]}
              </Text>
            </View>
            {realtimeStatus === 'failed' && onReconnect ? (
              <Pressable
                testID="conversations-reconnect-button"
                accessibilityRole="button"
                onPress={onReconnect}
                style={({ pressed }) => [styles.reconnectBtn, pressed && styles.buttonPressed]}
              >
                <Text style={styles.reconnectText}>Kết nối lại</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {error && conversations.length > 0 ? (
          <View testID="conversations-error-banner" style={styles.errorBanner}>
            <Text style={styles.errorBannerText} numberOfLines={2}>
              {error}
            </Text>
            {onRetry ? (
              <Pressable
                accessibilityRole="button"
                onPress={onRetry}
                style={({ pressed }) => [styles.reconnectBtn, pressed && styles.buttonPressed]}
              >
                <Text style={styles.reconnectText}>Thử lại</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={styles.listArea}>
          <View pointerEvents="none" style={styles.watermarkLayer}>
            <Image source={UTH_ROBOT_LOGO} style={styles.watermarkImage} resizeMode="contain" />
          </View>

          <FlatList
            testID="conversations-list"
            style={styles.list}
            data={filteredConversations}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            renderItem={renderConversationItem}
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            contentContainerStyle={
              filteredConversations.length === 0 ? styles.emptyContainer : styles.listContent
            }
            ItemSeparatorComponent={() => <View style={styles.cardGap} />}
            ListEmptyComponent={renderEmptyState()}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: chatPalette.surface,
  },
  container: {
    flex: 1,
    minHeight: 0,
    backgroundColor: chatPalette.canvas,
  },
  header: {
    flexShrink: 0,
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: chatPalette.border,
    gap: spacing.md,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: chatPalette.surfaceTint,
  },
  buttonPressed: {
    opacity: 0.72,
  },
  brandLogo: {
    width: 34,
    height: 31,
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  headerSubtitle: {
    fontSize: typography.caption,
    color: chatPalette.inkSecondary,
    marginTop: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: chatPalette.canvas,
    borderWidth: 1,
    borderColor: chatPalette.border,
    borderRadius: 14,
    paddingHorizontal: spacing.md,
  },
  searchInputWrap: {
    flex: 1,
    minWidth: 0,
  },
  searchInput: {
    minHeight: 42,
    borderWidth: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.xs,
    color: chatPalette.ink,
    fontSize: typography.body,
  },
  listArea: {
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
    width: 164,
    height: 150,
    opacity: 0.08,
  },
  list: {
    flex: 1,
    minHeight: 0,
    backgroundColor: 'transparent',
  },
  listContent: {
    paddingVertical: spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: chatPalette.surface,
    marginHorizontal: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: chatPalette.border,
  },
  cardPressed: {
    backgroundColor: chatPalette.surfaceTint,
    borderColor: chatPalette.borderStrong,
  },
  cardGap: {
    height: 10,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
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
    minWidth: 0,
  },
  conversationName: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: chatPalette.ink,
    flexShrink: 1,
  },
  typeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  groupBadge: {
    backgroundColor: chatPalette.groupBg,
    borderColor: chatPalette.groupBorder,
  },
  directBadge: {
    backgroundColor: chatPalette.directBg,
    borderColor: chatPalette.directBorder,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  groupBadgeText: {
    color: chatPalette.groupText,
  },
  directBadgeText: {
    color: chatPalette.directText,
  },
  timeText: {
    fontSize: typography.caption,
    color: chatPalette.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  timeTextUnread: {
    color: chatPalette.primary,
    fontWeight: '600',
  },
  roomMeta: {
    fontSize: typography.caption,
    color: chatPalette.inkSecondary,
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
    fontSize: 14,
    color: chatPalette.inkSecondary,
  },
  previewTextUnread: {
    color: chatPalette.ink,
    fontWeight: '500',
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.primary,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: {
    fontSize: typography.caption,
    fontWeight: '700',
    color: chatPalette.textInverse,
    fontVariant: ['tabular-nums'],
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
    opacity: 0.75,
    marginBottom: spacing.xs,
  },
  emptyTitle: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  emptySubtitle: {
    fontSize: 14,
    color: chatPalette.inkSecondary,
    textAlign: 'center',
  },
  emptyAction: {
    marginTop: spacing.xs,
    minWidth: 160,
  },
  statusBar: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: chatPalette.border,
  },
  statusReady: {
    backgroundColor: chatPalette.surfaceTint,
  },
  statusWarning: {
    backgroundColor: '#FEF3C7',
    borderBottomColor: '#FDE68A',
  },
  statusError: {
    backgroundColor: '#FEE2E2',
    borderBottomColor: '#FECACA',
  },
  errorBanner: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: '#FEF3C7',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
  },
  errorBannerText: {
    flex: 1,
    fontSize: typography.caption,
    fontWeight: '500',
    color: '#92400E',
  },
  statusLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
  },
  dotReady: {
    backgroundColor: chatPalette.online,
  },
  dotWarning: {
    backgroundColor: '#D97706',
  },
  dotError: {
    backgroundColor: '#DC2626',
  },
  statusText: {
    flex: 1,
    fontSize: typography.caption,
    fontWeight: '500',
  },
  statusTextReady: {
    color: chatPalette.directText,
  },
  statusTextWarning: {
    color: '#92400E',
  },
  statusTextError: {
    color: '#991B1B',
  },
  reconnectBtn: {
    backgroundColor: chatPalette.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  reconnectText: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: chatPalette.textInverse,
  },
});
