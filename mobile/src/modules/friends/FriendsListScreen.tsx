import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components';
import { chatPalette, UTH_ROBOT_LOGO } from '@/modules/chat/chatTheme';
import { radius, spacing, typography } from '@/theme';

import type { FriendItem } from './types';

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function filterAndSortFriends(
  friends: FriendItem[],
  rawQuery: string,
): FriendItem[] {
  const keyword = normalizeSearchText(rawQuery);
  const filtered = keyword
    ? friends.filter((friend) => {
        const nameMatch = normalizeSearchText(friend.displayName).includes(keyword);
        const idMatch = normalizeSearchText(friend.identifier).includes(keyword);
        const subtitleMatch = friend.subtitle
          ? normalizeSearchText(friend.subtitle).includes(keyword)
          : false;
        return nameMatch || idMatch || subtitleMatch;
      })
    : friends;

  return [...filtered].sort((a, b) =>
    a.displayName.localeCompare(b.displayName, 'vi', { sensitivity: 'base' }),
  );
}

export interface FriendsListScreenProps {
  friends: FriendItem[];
  pendingRequestsCount?: number;
  loading?: boolean;
  refreshing?: boolean;
  error?: string | null;
  onRefresh?: () => void;
  onRetry?: () => void;
  onAddFriend?: () => void;
  onOpenFriendRequests?: () => void;
  onOpenGroups?: () => void;
  onOpenDepartments?: () => void;
  onSelectFriend?: (friend: FriendItem) => void;
  onCallFriend?: (friend: FriendItem) => void;
  onMessageFriend?: (friend: FriendItem) => void;
}

interface QuickActionItem {
  key: string;
  label: string;
  icon: 'person-add-outline' | 'people-outline' | 'business-outline';
  badge?: number;
  onPress?: () => void;
}

/**
 * Màn hình Danh sách bạn bè / Danh bạ dùng chung cho Android & iOS (W4-AND-01).
 * Thiết kế bám sát mockup `05 - DANH BẠ`.
 */
export function FriendsListScreen({
  friends,
  pendingRequestsCount = 0,
  loading = false,
  refreshing = false,
  error = null,
  onRefresh,
  onRetry,
  onAddFriend,
  onOpenFriendRequests,
  onOpenGroups,
  onOpenDepartments,
  onSelectFriend,
  onCallFriend,
  onMessageFriend,
}: FriendsListScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const displayedFriends = useMemo(
    () => filterAndSortFriends(friends, searchQuery),
    [friends, searchQuery],
  );

  const quickActions: QuickActionItem[] = useMemo(
    () => [
      {
        key: 'requests',
        label: 'Lời mời kết bạn',
        icon: 'person-add-outline',
        badge: pendingRequestsCount,
        onPress: onOpenFriendRequests,
      },
      {
        key: 'groups',
        label: 'Danh sách nhóm',
        icon: 'people-outline',
        onPress: onOpenGroups,
      },
      {
        key: 'departments',
        label: 'Danh bạ đơn vị / Khoa',
        icon: 'business-outline',
        onPress: onOpenDepartments,
      },
    ],
    [pendingRequestsCount, onOpenFriendRequests, onOpenGroups, onOpenDepartments],
  );

  const isFiltering = searchQuery.trim().length > 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Image
              source={UTH_ROBOT_LOGO}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel="Logo UTH CHAT"
            />
            <Text style={styles.headerTitle} numberOfLines={1}>
              Danh bạ
            </Text>
          </View>

          <Pressable
            testID="friends-add-button"
            accessibilityRole="button"
            accessibilityLabel="Thêm bạn"
            onPress={onAddFriend}
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
          >
            <Ionicons name="add" size={18} color={chatPalette.primaryDeep} />
            <Text style={styles.addButtonText}>Thêm bạn</Text>
          </Pressable>
        </View>

        <View style={styles.searchWrap}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={18} color={chatPalette.inkSecondary} />
            <TextInput
              testID="friends-search-input"
              accessibilityLabel="Tìm kiếm người dùng, nhóm, đơn vị"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Tìm kiếm người dùng, nhóm, đơn vị..."
              placeholderTextColor={chatPalette.inkMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.searchInput}
            />
            {searchQuery.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xóa tìm kiếm"
                onPress={() => setSearchQuery('')}
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={18} color={chatPalette.inkMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <FlatList
          testID="friends-list"
          style={styles.list}
          data={loading || error ? [] : displayedFriends}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={
            displayedFriends.length === 0 || loading || error
              ? styles.emptyListContent
              : styles.listContent
          }
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[chatPalette.primary]}
                tintColor={chatPalette.primary}
              />
            ) : undefined
          }
          ListHeaderComponent={
            <View>
              <View style={styles.quickCard}>
                {quickActions.map((action, index) => (
                  <View key={action.key}>
                    <Pressable
                      testID={`friends-quick-${action.key}`}
                      accessibilityRole="button"
                      onPress={action.onPress}
                      style={({ pressed }) => [styles.quickRow, pressed && styles.rowPressed]}
                    >
                      <View style={styles.quickIconWrap}>
                        <Ionicons name={action.icon} size={20} color={chatPalette.primaryDeep} />
                      </View>
                      <Text style={styles.quickLabel} numberOfLines={1}>
                        {action.label}
                      </Text>
                      {action.badge && action.badge > 0 ? (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>
                            {action.badge > 99 ? '99+' : action.badge}
                          </Text>
                        </View>
                      ) : null}
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={chatPalette.inkMuted}
                      />
                    </Pressable>
                    {index < quickActions.length - 1 ? <View style={styles.quickDivider} /> : null}
                  </View>
                ))}
              </View>

              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Danh bạ cá nhân (A - Z)</Text>
                {!loading && !error ? (
                  <Text style={styles.sectionCount}>{displayedFriends.length}</Text>
                ) : null}
              </View>
            </View>
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => {
            const subtitleText = item.subtitle?.trim() || item.identifier;
            return (
              <Pressable
                testID={`friend-row-${item.id}`}
                accessibilityRole="button"
                onPress={() => (onSelectFriend ?? onMessageFriend)?.(item)}
                style={({ pressed }) => [styles.friendRow, pressed && styles.rowPressed]}
              >
                <View style={styles.avatarWrap}>
                  <Avatar name={item.displayName} size={46} />
                  {item.isOnline ? <View style={styles.onlineDot} /> : null}
                </View>

                <View style={styles.friendMeta}>
                  <Text style={styles.friendName} numberOfLines={1}>
                    {item.displayName}
                  </Text>
                  <Text style={styles.friendSubtitle} numberOfLines={1}>
                    {subtitleText}
                  </Text>
                </View>

                <View style={styles.actions}>
                  <Pressable
                    testID={`friend-call-${item.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Gọi ${item.displayName}`}
                    hitSlop={6}
                    onPress={() => onCallFriend?.(item)}
                    style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
                  >
                    <Ionicons name="call-outline" size={20} color={chatPalette.primaryDeep} />
                  </Pressable>

                  <Pressable
                    testID={`friend-chat-${item.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Nhắn tin ${item.displayName}`}
                    hitSlop={6}
                    onPress={() => (onMessageFriend ?? onSelectFriend)?.(item)}
                    style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
                  >
                    <Ionicons
                      name="chatbubble-outline"
                      size={19}
                      color={chatPalette.primaryDeep}
                    />
                  </Pressable>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            loading ? (
              <View style={styles.stateBox}>
                <ActivityIndicator size="small" color={chatPalette.primary} />
                <Text style={styles.stateSubtitle}>Đang tải danh sách bạn bè...</Text>
              </View>
            ) : error ? (
              <View style={styles.stateBox}>
                <Ionicons name="cloud-offline-outline" size={38} color={chatPalette.inkMuted} />
                <Text style={styles.stateTitle}>Không tải được danh bạ</Text>
                <Text style={styles.stateSubtitle}>{error}</Text>
                {onRetry ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={onRetry}
                    style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.retryText}>Thử lại</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View style={styles.stateBox}>
                <Ionicons name="people-outline" size={40} color={chatPalette.inkMuted} />
                <Text style={styles.stateTitle}>
                  {isFiltering ? 'Không tìm thấy kết quả' : 'Chưa có bạn bè nào'}
                </Text>
                <Text style={styles.stateSubtitle}>
                  {isFiltering
                    ? 'Thử tìm bằng tên, MSSV hoặc đơn vị khác.'
                    : 'Bấm "+ Thêm bạn" để bắt đầu kết nối.'}
                </Text>
              </View>
            )
          }
        />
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
    backgroundColor: chatPalette.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    backgroundColor: chatPalette.surface,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  logo: {
    width: 36,
    height: 36,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  addButtonText: {
    fontSize: typography.body - 1,
    fontWeight: '600',
    color: chatPalette.primaryDeep,
  },
  pressed: {
    opacity: 0.7,
  },
  searchWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: chatPalette.surface,
    borderBottomWidth: 1,
    borderBottomColor: chatPalette.border,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: chatPalette.surfaceTint,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 42,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: typography.body - 1,
    color: chatPalette.ink,
    paddingVertical: 0,
  },
  list: {
    flex: 1,
    backgroundColor: chatPalette.surface,
  },
  listContent: {
    paddingBottom: spacing.lg,
  },
  emptyListContent: {
    flexGrow: 1,
    paddingBottom: spacing.lg,
  },
  quickCard: {
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 6,
    borderBottomColor: chatPalette.canvas,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 13,
  },
  rowPressed: {
    backgroundColor: chatPalette.canvas,
  },
  quickIconWrap: {
    width: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    flex: 1,
    fontSize: typography.body,
    fontWeight: '500',
    color: chatPalette.ink,
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  quickDivider: {
    height: 1,
    backgroundColor: chatPalette.border,
    marginLeft: 30 + spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md + 2,
    paddingBottom: spacing.xs + 2,
    backgroundColor: chatPalette.surface,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '600',
    color: chatPalette.inkMuted,
  },
  separator: {
    height: 1,
    backgroundColor: chatPalette.border,
    marginLeft: spacing.lg + 46 + spacing.md,
    marginRight: spacing.lg,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 11,
    backgroundColor: chatPalette.surface,
  },
  avatarWrap: {
    position: 'relative',
  },
  onlineDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: chatPalette.online,
    borderWidth: 2,
    borderColor: chatPalette.surface,
  },
  friendMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  friendName: {
    fontSize: typography.body,
    fontWeight: '600',
    color: chatPalette.ink,
  },
  friendSubtitle: {
    fontSize: typography.caption,
    color: chatPalette.inkSecondary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  actionButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    gap: spacing.xs + 2,
  },
  stateTitle: {
    fontSize: typography.body,
    fontWeight: '700',
    color: chatPalette.ink,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: typography.caption + 1,
    color: chatPalette.inkSecondary,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: spacing.sm,
    backgroundColor: chatPalette.primaryDeep,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  retryText: {
    color: chatPalette.textInverse,
    fontSize: typography.caption + 1,
    fontWeight: '700',
  },
});
