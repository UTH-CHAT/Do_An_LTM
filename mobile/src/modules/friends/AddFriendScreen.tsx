import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components';
import { chatPalette, searchUsers, type ApiDirectoryUser } from '@/modules/chat';
import { AppApiError } from '@/services/api/errors';
import { radius, spacing, typography } from '@/theme';

import {
  fetchCurrentUserId,
  fetchFriends,
  fetchFriendshipStatus,
  sendFriendRequest,
  type FriendshipRelationshipStatus,
} from './friendsApi';

const SEARCH_DEBOUNCE_MS = 350;
const SEARCH_LIMIT = 20;
const STATUS_FETCH_CONCURRENCY = 4;

type RowRelationStatus = FriendshipRelationshipStatus | 'loading' | 'unknown';

interface FeedbackBanner {
  tone: 'success' | 'error';
  message: string;
}

const friendPalette = {
  divider: '#E5EEEC',
  inputBg: '#F0F5F4',
  mutedBg: '#F1F5F6',
  mutedBorder: '#D8E2E4',
  successBg: '#ECFDF5',
  successBorder: '#A7F3D0',
  successText: '#065F46',
  incomingBg: '#FEF3C7',
  incomingBorder: '#FDE68A',
  incomingText: '#92400E',
  errorBg: '#FEF2F2',
  errorBorder: '#FECACA',
  errorText: '#DC2626',
} as const;

export interface AddFriendScreenProps {
  getBearerToken: () => string;
  onBack: () => void;
}

function getUserLabel(user: ApiDirectoryUser): string {
  const name = user.displayName.trim();
  return name.length > 0 ? name : user.identifier;
}

function mapSearchError(error: unknown): string {
  if (error instanceof AppApiError) {
    if (error.kind === 'network' || error.kind === 'timeout') {
      return 'Không kết nối được máy chủ khi tìm người dùng.';
    }
    const rawCode: string | undefined = error.code;
    if (error.status === 429 || rawCode === 'RATE_LIMITED') {
      return 'Bạn tìm kiếm quá nhanh, vui lòng đợi vài giây rồi thử lại.';
    }
    if (error.message) {
      return error.message;
    }
  }
  return 'Không thể tìm kiếm người dùng. Vui lòng thử lại.';
}

function mapSendFriendError(error: unknown, targetLabel: string): string {
  if (error instanceof AppApiError) {
    if (error.kind === 'network' || error.kind === 'timeout') {
      return 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.';
    }
    const rawCode: string | undefined = error.code;
    if (error.status === 429 || rawCode === 'RATE_LIMITED') {
      return 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít giây.';
    }
    if (error.status === 404 || rawCode === 'USER_NOT_FOUND') {
      return `Không tìm thấy tài khoản ${targetLabel} hoặc tài khoản đã bị khóa.`;
    }
    if (error.status === 400 || rawCode === 'INVALID_REQUEST') {
      return error.message || 'Không thể gửi lời mời kết bạn cho tài khoản này.';
    }
    if (error.status === 409) {
      return `Đã là bạn bè hoặc đang có lời mời kết bạn với ${targetLabel}.`;
    }
    if (error.message) {
      return error.message;
    }
  }
  return 'Không gửi được lời mời kết bạn. Vui lòng thử lại.';
}

function mapConflictStatusMessage(
  status: FriendshipRelationshipStatus,
  targetLabel: string,
): string {
  if (status === 'FRIENDS') {
    return `Bạn và ${targetLabel} đã là bạn bè.`;
  }
  if (status === 'PENDING_OUTGOING') {
    return `Bạn đã gửi lời mời kết bạn tới ${targetLabel} trước đó.`;
  }
  if (status === 'PENDING_INCOMING') {
    return `${targetLabel} đã gửi lời mời cho bạn. Hãy mở mục Lời mời đã nhận để đồng ý.`;
  }
  return `Không thể gửi lời mời lúc này. Vui lòng thử lại.`;
}

/**
 * Màn hình tìm người và gửi lời mời kết bạn (W4-AND-02).
 * Tái dùng `searchUsers` (`GET /api/v1/users/search`) và nối API `W4-BE-02` (`/api/v1/friends/**`).
 */
export function AddFriendScreen({ getBearerToken, onBack }: AddFriendScreenProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ApiDirectoryUser[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [statusByUserId, setStatusByUserId] = useState<Record<string, RowRelationStatus>>({});
  const [sendingUserIds, setSendingUserIds] = useState<Record<string, boolean>>({});
  const [isSearching, setIsSearching] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

  const mountedRef = useRef(true);
  const searchSeqRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const friendIdSetRef = useRef<Set<string>>(new Set());
  const statusCacheRef = useRef(new Map<string, FriendshipRelationshipStatus>());
  const currentUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const loadAccountContext = useCallback(async () => {
    const token = getBearerToken();
    if (!token) return;

    const [meId, friends] = await Promise.all([
      fetchCurrentUserId({ bearerToken: token }),
      fetchFriends({ bearerToken: token }).catch(() => null),
    ]);

    if (!mountedRef.current) return;

    if (meId) {
      currentUserIdRef.current = meId;
      setCurrentUserId(meId);
    }

    if (friends) {
      const nextFriendIds = new Set(friends.map((item) => item.userId));
      friendIdSetRef.current = nextFriendIds;
      for (const friendId of nextFriendIds) {
        statusCacheRef.current.set(friendId, 'FRIENDS');
      }
    }
  }, [getBearerToken]);

  useEffect(() => {
    void loadAccountContext();
  }, [loadAccountContext]);

  const hydrateStatuses = useCallback(
    async (users: ApiDirectoryUser[], seq: number, bypassCache: boolean) => {
      const token = getBearerToken();
      if (!token || users.length === 0) return;

      const initialPatch: Record<string, RowRelationStatus> = {};
      const toFetch: ApiDirectoryUser[] = [];

      for (const user of users) {
        if (currentUserIdRef.current && user.id === currentUserIdRef.current) {
          continue;
        }
        if (!bypassCache) {
          const cached = statusCacheRef.current.get(user.id);
          if (cached) {
            initialPatch[user.id] = cached;
            continue;
          }
        }
        if (friendIdSetRef.current.has(user.id)) {
          statusCacheRef.current.set(user.id, 'FRIENDS');
          initialPatch[user.id] = 'FRIENDS';
          continue;
        }
        initialPatch[user.id] = 'loading';
        toFetch.push(user);
      }

      if (mountedRef.current && searchSeqRef.current === seq) {
        setStatusByUserId((prev) => ({ ...prev, ...initialPatch }));
      }

      for (let i = 0; i < toFetch.length; i += STATUS_FETCH_CONCURRENCY) {
        if (!mountedRef.current || searchSeqRef.current !== seq) return;
        const batch = toFetch.slice(i, i + STATUS_FETCH_CONCURRENCY);
        const batchPatch: Record<string, RowRelationStatus> = {};

        await Promise.all(
          batch.map(async (user) => {
            try {
              const info = await fetchFriendshipStatus(user.id, { bearerToken: token });
              statusCacheRef.current.set(user.id, info.status);
              if (info.status === 'FRIENDS') {
                friendIdSetRef.current.add(user.id);
              }
              batchPatch[user.id] = info.status;
            } catch {
              batchPatch[user.id] = 'unknown';
            }
          }),
        );

        if (mountedRef.current && searchSeqRef.current === seq) {
          setStatusByUserId((prev) => ({ ...prev, ...batchPatch }));
        }
      }
    },
    [getBearerToken],
  );

  const runSearch = useCallback(
    async (rawQuery: string, options?: { bypassCache?: boolean; isPullRefresh?: boolean }) => {
      const trimmed = rawQuery.trim();
      const seq = searchSeqRef.current + 1;
      searchSeqRef.current = seq;

      if (trimmed.length < 2) {
        setResults([]);
        setSearchError(null);
        setIsSearching(false);
        setIsRefreshing(false);
        return;
      }

      const token = getBearerToken();
      if (!token) {
        setIsSearching(false);
        setIsRefreshing(false);
        return;
      }

      if (options?.isPullRefresh) {
        setIsRefreshing(true);
      } else {
        setIsSearching(true);
      }
      setSearchError(null);

      try {
        const users = await searchUsers(trimmed, {
          bearerToken: token,
          limit: SEARCH_LIMIT,
        });
        if (!mountedRef.current || searchSeqRef.current !== seq) return;

        setResults(users);
        setIsSearching(false);
        setIsRefreshing(false);

        void hydrateStatuses(users, seq, Boolean(options?.bypassCache));
      } catch (error) {
        if (!mountedRef.current || searchSeqRef.current !== seq) return;
        setSearchError(mapSearchError(error));
        setIsSearching(false);
        setIsRefreshing(false);
      }
    },
    [getBearerToken, hydrateStatuses],
  );

  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      searchSeqRef.current += 1;
      setResults([]);
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      void runSearch(trimmed);
    }, SEARCH_DEBOUNCE_MS);
  }, [query, runSearch]);

  const handleRefresh = useCallback(async () => {
    statusCacheRef.current.clear();
    await loadAccountContext();
    if (query.trim().length >= 2) {
      await runSearch(query, { bypassCache: true, isPullRefresh: true });
    } else {
      setIsRefreshing(false);
    }
  }, [loadAccountContext, query, runSearch]);

  const handleSendRequest = useCallback(
    async (user: ApiDirectoryUser) => {
      const token = getBearerToken();
      if (!token || sendingUserIds[user.id]) return;

      const label = getUserLabel(user);
      setFeedback(null);
      setSendingUserIds((prev) => ({ ...prev, [user.id]: true }));

      try {
        await sendFriendRequest(user.id, { bearerToken: token });
        if (!mountedRef.current) return;

        statusCacheRef.current.set(user.id, 'PENDING_OUTGOING');
        setStatusByUserId((prev) => ({ ...prev, [user.id]: 'PENDING_OUTGOING' }));
        setFeedback({
          tone: 'success',
          message: `Đã gửi lời mời kết bạn tới ${label}.`,
        });
      } catch (error) {
        if (!mountedRef.current) return;

        if (error instanceof AppApiError && error.status === 409) {
          try {
            const refreshed = await fetchFriendshipStatus(user.id, { bearerToken: token });
            if (!mountedRef.current) return;
            statusCacheRef.current.set(user.id, refreshed.status);
            if (refreshed.status === 'FRIENDS') {
              friendIdSetRef.current.add(user.id);
            }
            setStatusByUserId((prev) => ({ ...prev, [user.id]: refreshed.status }));
            setFeedback({
              tone: 'error',
              message: mapConflictStatusMessage(refreshed.status, label),
            });
            return;
          } catch {
            // Fallback sang thông điệp 409 mặc định bên dưới.
          }
        }

        setFeedback({
          tone: 'error',
          message: mapSendFriendError(error, label),
        });
      } finally {
        if (mountedRef.current) {
          setSendingUserIds((prev) => {
            const next = { ...prev };
            delete next[user.id];
            return next;
          });
        }
      }
    },
    [getBearerToken, sendingUserIds],
  );

  function renderAction(user: ApiDirectoryUser) {
    const isSelf = currentUserId !== null && user.id === currentUserId;
    if (isSelf) {
      return (
        <View style={styles.selfBadge}>
          <Text style={styles.selfBadgeText}>Bạn</Text>
        </View>
      );
    }

    const isSending = Boolean(sendingUserIds[user.id]);
    const status = statusByUserId[user.id] ?? 'unknown';

    if (status === 'loading') {
      return (
        <View style={styles.statusLoader}>
          <ActivityIndicator size="small" color={chatPalette.primary} />
        </View>
      );
    }

    if (status === 'FRIENDS') {
      return (
        <View testID={`add-friend-status-${user.id}`} style={styles.friendBadge}>
          <Ionicons name="checkmark-circle-outline" size={15} color={friendPalette.successText} />
          <Text style={styles.friendBadgeText}>Bạn bè</Text>
        </View>
      );
    }

    if (status === 'PENDING_OUTGOING') {
      return (
        <View testID={`add-friend-status-${user.id}`} style={styles.sentBadge}>
          <Ionicons name="time-outline" size={15} color={chatPalette.inkSecondary} />
          <Text style={styles.sentBadgeText}>Đã gửi</Text>
        </View>
      );
    }

    if (status === 'PENDING_INCOMING') {
      return (
        <View testID={`add-friend-status-${user.id}`} style={styles.incomingBadge}>
          <Ionicons name="mail-unread-outline" size={14} color={friendPalette.incomingText} />
          <Text style={styles.incomingBadgeText}>Chờ duyệt</Text>
        </View>
      );
    }

    return (
      <Pressable
        testID={`add-friend-send-${user.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Gửi lời mời kết bạn tới ${getUserLabel(user)}`}
        disabled={isSending}
        onPress={() => void handleSendRequest(user)}
        style={({ pressed }) => [
          styles.addButton,
          isSending && styles.addButtonDisabled,
          pressed && !isSending && styles.pressed,
        ]}
      >
        {isSending ? (
          <ActivityIndicator size="small" color={chatPalette.textInverse} />
        ) : (
          <>
            <Ionicons name="person-add-outline" size={15} color={chatPalette.textInverse} />
            <Text style={styles.addButtonText}>Kết bạn</Text>
          </>
        )}
      </Pressable>
    );
  }

  const trimmedQuery = query.trim();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
      <View style={styles.header}>
        <Pressable
          testID="add-friend-back"
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={onBack}
          style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="chevron-back" size={24} color={chatPalette.ink} />
        </Pressable>

        <Text style={styles.headerTitle} numberOfLines={1}>
          Thêm bạn bè
        </Text>

        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color={chatPalette.inkMuted} />
          <TextInput
            testID="add-friend-search-input"
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              if (feedback) setFeedback(null);
            }}
            placeholder="Nhập tên hoặc MSSV để tìm bạn..."
            placeholderTextColor={chatPalette.inkMuted}
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => {
              if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
                debounceTimerRef.current = null;
              }
              void runSearch(query);
            }}
          />
          {query.length > 0 ? (
            <Pressable
              testID="add-friend-search-clear"
              accessibilityRole="button"
              accessibilityLabel="Xóa từ khóa tìm kiếm"
              onPress={() => {
                setQuery('');
                setFeedback(null);
              }}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color={chatPalette.inkMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {feedback ? (
        <View
          testID="add-friend-feedback"
          style={[
            styles.banner,
            feedback.tone === 'success' ? styles.successBanner : styles.errorBanner,
          ]}
        >
          <Ionicons
            name={feedback.tone === 'success' ? 'checkmark-circle-outline' : 'warning-outline'}
            size={18}
            color={feedback.tone === 'success' ? friendPalette.successText : friendPalette.errorText}
          />
          <Text
            style={[
              styles.bannerText,
              feedback.tone === 'success' ? styles.successText : styles.errorText,
            ]}
          >
            {feedback.message}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng thông báo"
            onPress={() => setFeedback(null)}
            hitSlop={6}
          >
            <Ionicons
              name="close"
              size={16}
              color={feedback.tone === 'success' ? friendPalette.successText : friendPalette.errorText}
            />
          </Pressable>
        </View>
      ) : null}

      {searchError ? (
        <View testID="add-friend-search-error" style={[styles.banner, styles.errorBanner]}>
          <Ionicons name="warning-outline" size={18} color={friendPalette.errorText} />
          <View style={styles.bannerBody}>
            <Text style={[styles.bannerText, styles.errorText]}>{searchError}</Text>
            <Pressable onPress={() => void runSearch(query, { bypassCache: true })}>
              <Text style={styles.retryLink}>Thử lại</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={styles.content}>
        {isSearching ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="small" color={chatPalette.primary} />
            <Text style={styles.stateSubtitle}>Đang tìm kiếm người dùng...</Text>
          </View>
        ) : (
          <FlatList
            data={results}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={results.length === 0 ? styles.emptyContainer : undefined}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => void handleRefresh()}
                colors={[chatPalette.primary]}
                tintColor={chatPalette.primary}
              />
            }
            ListHeaderComponent={
              results.length > 0 ? (
                <View style={styles.listHeader}>
                  <Text style={styles.listHeaderText}>
                    {`Kết quả tìm kiếm (${results.length})`}
                  </Text>
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              !searchError ? (
                <View style={styles.centerState}>
                  <View style={styles.emptyIconCircle}>
                    <Ionicons
                      name={trimmedQuery.length < 2 ? 'person-add-outline' : 'search-outline'}
                      size={28}
                      color={chatPalette.primary}
                    />
                  </View>
                  <Text style={styles.stateTitle}>
                    {trimmedQuery.length < 2
                      ? 'Tìm bạn bè trên UTH Chat'
                      : 'Không tìm thấy người dùng'}
                  </Text>
                  <Text style={styles.stateSubtitle}>
                    {trimmedQuery.length < 2
                      ? 'Nhập tên hoặc mã số sinh viên (tối thiểu 2 ký tự) để tìm và gửi lời mời kết bạn.'
                      : 'Kiểm tra lại tên hoặc mã số sinh viên bạn đã nhập.'}
                  </Text>
                </View>
              ) : undefined
            }
            renderItem={({ item, index }) => (
              <View
                testID={`add-friend-row-${item.id}`}
                style={[styles.userRow, index === results.length - 1 && styles.noBottomBorder]}
              >
                <Avatar name={getUserLabel(item)} size={44} />
                <View style={styles.userInfo}>
                  <Text style={styles.userName} numberOfLines={1}>
                    {getUserLabel(item)}
                  </Text>
                  <Text style={styles.userMeta} numberOfLines={1}>
                    {item.identifier}
                  </Text>
                </View>
                {renderAction(item)}
              </View>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: chatPalette.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    backgroundColor: chatPalette.surface,
    borderBottomWidth: 1,
    borderBottomColor: friendPalette.divider,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: typography.heading + 1,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  headerSpacer: {
    width: 40,
  },
  pressed: {
    opacity: 0.72,
  },
  searchSection: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: chatPalette.surface,
    borderBottomWidth: 1,
    borderBottomColor: friendPalette.divider,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: friendPalette.inputBg,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.body,
    color: chatPalette.ink,
    paddingVertical: spacing.xs + 2,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  successBanner: {
    backgroundColor: friendPalette.successBg,
    borderColor: friendPalette.successBorder,
  },
  errorBanner: {
    backgroundColor: friendPalette.errorBg,
    borderColor: friendPalette.errorBorder,
  },
  bannerBody: {
    flex: 1,
    gap: spacing.xs,
  },
  bannerText: {
    flex: 1,
    fontSize: typography.body - 1,
    lineHeight: 20,
  },
  successText: {
    color: friendPalette.successText,
  },
  errorText: {
    color: friendPalette.errorText,
  },
  retryLink: {
    fontSize: typography.body - 1,
    fontWeight: '700',
    color: friendPalette.errorText,
    textDecorationLine: 'underline',
  },
  content: {
    flex: 1,
    backgroundColor: chatPalette.canvas,
  },
  emptyContainer: {
    flexGrow: 1,
  },
  listHeader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs + 2,
    backgroundColor: chatPalette.canvas,
  },
  listHeaderText: {
    fontSize: typography.caption + 1,
    fontWeight: '700',
    color: chatPalette.inkSecondary,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: friendPalette.divider,
  },
  noBottomBorder: {
    borderBottomWidth: 0,
  },
  userInfo: {
    flex: 1,
    minWidth: 0,
  },
  userName: {
    fontSize: typography.body,
    fontWeight: '600',
    color: chatPalette.ink,
  },
  userMeta: {
    fontSize: typography.caption + 1,
    color: chatPalette.inkMuted,
    marginTop: 2,
  },
  statusLoader: {
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButton: {
    minWidth: 92,
    minHeight: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  addButtonDisabled: {
    backgroundColor: chatPalette.primaryDisabled,
  },
  addButtonText: {
    fontSize: typography.caption + 1,
    fontWeight: '700',
    color: chatPalette.textInverse,
  },
  selfBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.groupBg,
    borderWidth: 1,
    borderColor: chatPalette.groupBorder,
  },
  selfBadgeText: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: chatPalette.groupText,
  },
  friendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: friendPalette.successBg,
    borderWidth: 1,
    borderColor: friendPalette.successBorder,
  },
  friendBadgeText: {
    fontSize: typography.caption,
    fontWeight: '700',
    color: friendPalette.successText,
  },
  sentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: friendPalette.mutedBg,
    borderWidth: 1,
    borderColor: friendPalette.mutedBorder,
  },
  sentBadgeText: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: chatPalette.inkSecondary,
  },
  incomingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: friendPalette.incomingBg,
    borderWidth: 1,
    borderColor: friendPalette.incomingBorder,
  },
  incomingBadgeText: {
    fontSize: typography.caption,
    fontWeight: '700',
    color: friendPalette.incomingText,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.surfaceTint,
    borderWidth: 1,
    borderColor: chatPalette.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  stateTitle: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: chatPalette.ink,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: typography.body - 1,
    color: chatPalette.inkMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
});