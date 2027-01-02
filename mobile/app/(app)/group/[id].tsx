import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components';
import { getAccessToken, useAuth } from '@/modules/auth';
import {
  addGroupMembers,
  chatPalette,
  fetchConversations,
  GroupDetailsScreen,
  leaveGroupConversation,
  searchUsers,
  useRealtimeChat,
  type ApiConversationMember,
  type DirectoryUser,
} from '@/modules/chat';
import { AppApiError } from '@/services/api/errors';
import { spacing, typography } from '@/theme';

const MIN_SEARCH_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

function formatError(error: unknown, fallback: string): string {
  if (error instanceof AppApiError) {
    if (error.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    }
    return error.message || fallback;
  }
  return fallback;
}

/**
 * Route màn hình chi tiết nhóm (W3-AND-12):
 * - Xem danh sách thành viên (tải mới từ `GET /api/v1/conversations`)
 * - Thêm thành viên (`POST /api/v1/conversations/{id}/members`)
 * - Rời nhóm (`POST /api/v1/conversations/{id}/leave`)
 */
export default function GroupDetailsRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const conversationId = Array.isArray(params.id) ? params.id[0] : params.id;

  const { user } = useAuth();
  const { conversations, refreshConversations } = useRealtimeChat();
  const conversation = conversations.find((c) => c.id === conversationId);

  const [members, setMembers] = useState<ApiConversationMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);

  const [addModalVisible, setAddModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<DirectoryUser[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchRetryTick, setSearchRetryTick] = useState(0);
  const [isAddingMembers, setIsAddingMembers] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const activeRef = useRef(true);
  const loadSeqRef = useRef(0);
  const searchSeqRef = useRef(0);

  const loadMembers = useCallback(
    async (isPull = false) => {
      if (!conversationId) return;
      const token = getAccessToken();
      if (!token) {
        setError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        return;
      }

      const seq = loadSeqRef.current + 1;
      loadSeqRef.current = seq;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const items = await fetchConversations(token);
        if (!activeRef.current || loadSeqRef.current !== seq) return;
        const target = items.find((item) => item.id === conversationId);
        if (target) {
          setMembers(target.members);
        } else {
          setError('Bạn không còn thuộc nhóm này hoặc nhóm không tồn tại.');
        }
      } catch (err) {
        if (!activeRef.current || loadSeqRef.current !== seq) return;
        setError(formatError(err, 'Không thể tải danh sách thành viên.'));
      } finally {
        if (!activeRef.current || loadSeqRef.current !== seq) return;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [conversationId],
  );

  useFocusEffect(
    useCallback(() => {
      activeRef.current = true;
      void loadMembers(false);
      return () => {
        activeRef.current = false;
        loadSeqRef.current += 1;
      };
    }, [loadMembers]),
  );

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(app)/conversations');
    }
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (isLeaving) return true;
        handleBack();
        return true;
      });
      return () => sub.remove();
    }, [handleBack, isLeaving]),
  );

  useEffect(() => {
    if (!addModalVisible) return;
    const keyword = searchQuery.trim();
    if (keyword.length < MIN_SEARCH_LENGTH) {
      searchSeqRef.current += 1;
      setSearchResults([]);
      setSearchError(null);
      setIsSearchingUsers(false);
      return;
    }

    const seq = searchSeqRef.current + 1;
    searchSeqRef.current = seq;
    setIsSearchingUsers(true);
    setSearchError(null);

    const timer = setTimeout(() => {
      const token = getAccessToken();
      if (!token) {
        if (searchSeqRef.current === seq) {
          setIsSearchingUsers(false);
          setSearchError('Phiên đăng nhập đã hết hạn.');
        }
        return;
      }

      void searchUsers(keyword, { bearerToken: token, limit: 20 })
        .then((users) => {
          if (searchSeqRef.current !== seq) return;
          setSearchResults(users);
        })
        .catch((err) => {
          if (searchSeqRef.current !== seq) return;
          setSearchResults([]);
          setSearchError(formatError(err, 'Không thể tìm kiếm người dùng.'));
        })
        .finally(() => {
          if (searchSeqRef.current === seq) {
            setIsSearchingUsers(false);
          }
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [addModalVisible, searchQuery, searchRetryTick]);

  async function handleConfirmAddMembers(memberIds: string[]) {
    if (!conversationId) return;
    const token = getAccessToken();
    if (!token) {
      setAddError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      return;
    }

    setIsAddingMembers(true);
    setAddError(null);
    try {
      const updated = await addGroupMembers(conversationId, memberIds, token);
      setMembers(updated.members);
      void refreshConversations();
      setAddModalVisible(false);
      setSearchQuery('');
      setSearchResults([]);
    } catch (err) {
      setAddError(formatError(err, 'Không thể thêm thành viên vào nhóm.'));
    } finally {
      setIsAddingMembers(false);
    }
  }

  function handleLeaveGroup() {
    if (!conversationId || isLeaving) return;
    Alert.alert(
      'Rời nhóm',
      'Sau khi rời nhóm, bạn sẽ không nhận tin nhắn mới từ nhóm này nữa. Bạn có chắc muốn rời?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Rời nhóm',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const token = getAccessToken();
              if (!token) {
                setError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
                return;
              }
              setIsLeaving(true);
              setError(null);
              try {
                await leaveGroupConversation(conversationId, token);
                void refreshConversations();
                router.replace('/(app)/conversations');
              } catch (err) {
                setError(formatError(err, 'Không thể rời nhóm lúc này.'));
                setIsLeaving(false);
              }
            })();
          },
        },
      ],
    );
  }

  if (!conversation || !conversation.isGroup) {
    return (
      <SafeAreaView style={styles.fallbackSafe} edges={['top', 'right', 'bottom', 'left']}>
        <View style={styles.fallbackBox}>
          <Text style={styles.fallbackTitle}>
            {!conversation ? 'Không tìm thấy nhóm' : 'Đây không phải phòng chat nhóm'}
          </Text>
          <AppButton title="Quay lại" variant="secondary" onPress={handleBack} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <GroupDetailsScreen
      conversation={conversation}
      members={members}
      currentUserId={user?.id}
      loading={loading}
      refreshing={refreshing}
      error={error}
      isLeaving={isLeaving}
      onBack={handleBack}
      onRefresh={() => {
        void loadMembers(true);
      }}
      onLeaveGroup={handleLeaveGroup}
      addModalVisible={addModalVisible}
      onOpenAddModal={() => {
        setAddError(null);
        setAddModalVisible(true);
      }}
      onCloseAddModal={() => {
        setAddModalVisible(false);
        setSearchQuery('');
        setSearchResults([]);
        setAddError(null);
      }}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      searchResults={searchResults}
      isSearchingUsers={isSearchingUsers}
      searchError={searchError}
      onRetrySearch={() => setSearchRetryTick((t) => t + 1)}
      isAddingMembers={isAddingMembers}
      addError={addError}
      onConfirmAddMembers={(ids) => {
        void handleConfirmAddMembers(ids);
      }}
    />
  );
}

const styles = StyleSheet.create({
  fallbackSafe: {
    flex: 1,
    backgroundColor: chatPalette.canvas,
  },
  fallbackBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  fallbackTitle: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: chatPalette.ink,
    textAlign: 'center',
  },
});