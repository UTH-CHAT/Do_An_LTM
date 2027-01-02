import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, BackHandler, StyleSheet, View } from 'react-native';

import { AppBottomTabBar } from '@/components';
import { getAccessToken } from '@/modules/auth';
import {
  fetchFriends,
  fetchPendingIncomingRequestsCount,
  FriendsListScreen,
  type FriendItem,
} from '@/modules/friends';
import { AppApiError } from '@/services/api/errors';

function mapFriendsLoadError(error: unknown): string {
  if (error instanceof AppApiError) {
    if (error.status === 404 || error.status === 501) {
      return 'Tính năng danh sách bạn bè đang chờ Backend cập nhật.';
    }
    if (error.kind === 'network' || error.kind === 'timeout') {
      return 'Không kết nối được tới máy chủ. Vui lòng kiểm tra mạng và thử lại.';
    }
    return error.message;
  }
  return 'Không tải được danh sách bạn bè. Vui lòng thử lại.';
}

/**
 * Route màn hình Danh bạ / Danh sách bạn bè (`W4-AND-01`).
 * Nối sẵn API theo đặc tả `W4-BE-01` (`/api/v1/friends` và `/api/v1/friends/requests`).
 */
export default function ContactsRoute() {
  const router = useRouter();
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);

  const loadFriends = useCallback(async (options?: { isRefresh?: boolean }) => {
    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;

    const token = getAccessToken();
    if (!token) {
      setLoading(false);
      setRefreshing(false);
      setError('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
      return;
    }

    if (options?.isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const [items, pendingCount] = await Promise.all([
        fetchFriends({ bearerToken: token }),
        fetchPendingIncomingRequestsCount({ bearerToken: token }),
      ]);
      if (!mountedRef.current || requestSeqRef.current !== seq) return;

      setFriends(
        items.map((item) => ({
          id: item.userId,
          identifier: item.identifier,
          displayName: item.displayName,
        })),
      );
      setPendingRequestsCount(pendingCount);
    } catch (err) {
      if (!mountedRef.current || requestSeqRef.current !== seq) return;
      setError(mapFriendsLoadError(err));
    } finally {
      if (mountedRef.current && requestSeqRef.current === seq) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Tải lại danh sách bạn bè mỗi khi quay lại tab Danh bạ; Back Android quay về Trò chuyện.
  useFocusEffect(
    useCallback(() => {
      mountedRef.current = true;
      void loadFriends();

      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        router.replace('/(app)/conversations');
        return true;
      });
      return () => {
        mountedRef.current = false;
        subscription.remove();
      };
    }, [loadFriends, router]),
  );

  function showComingSoon(title: string, message: string) {
    Alert.alert(title, message);
  }

  function handleOpenDirectChat(friend: FriendItem) {
    // TODO (W4-IOS-03): Nối createOrGetDirectConversation(friend.id) để mở chat 1-1 thật.
    showComingSoon(
      `Nhắn tin với ${friend.displayName}`,
      'Tính năng bấm bạn bè mở chat 1-1 sẽ được nối ở task W4-IOS-03.',
    );
  }

  function handleCallFriend(friend: FriendItem) {
    // TODO (W4-AND-06): Nối nút gọi video 1-1 khi Backend chốt W4-BE-04.
    showComingSoon(
      `Gọi ${friend.displayName}`,
      'Tính năng gọi video 1-1 sẽ được kết nối sau khi Backend chốt W4-BE-04.',
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <FriendsListScreen
          friends={friends}
          pendingRequestsCount={pendingRequestsCount}
          loading={loading}
          refreshing={refreshing}
          error={error}
          onRefresh={() => {
            void loadFriends({ isRefresh: true });
          }}
          onRetry={() => {
            void loadFriends();
          }}
          onAddFriend={() =>
            showComingSoon(
              'Thêm bạn',
              'Màn hình tìm người và gửi lời mời kết bạn sẽ được nối ở task W4-AND-02.',
            )
          }
          onOpenFriendRequests={() =>
            showComingSoon(
              'Lời mời kết bạn',
              'Màn hình lời mời đã nhận (đồng ý / từ chối) sẽ được nối ở task W4-AND-03.',
            )
          }
          onOpenGroups={() =>
            showComingSoon(
              'Danh sách nhóm',
              'Bạn có thể xem các nhóm hiện có trong tab Trò chuyện.',
            )
          }
          onOpenDepartments={() =>
            showComingSoon(
              'Danh bạ đơn vị / Khoa',
              'Tính năng danh bạ đơn vị / Khoa sẽ được bổ sung ở bản cập nhật sau.',
            )
          }
          onSelectFriend={handleOpenDirectChat}
          onMessageFriend={handleOpenDirectChat}
          onCallFriend={handleCallFriend}
        />
      </View>
      <AppBottomTabBar activeTab="contacts" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    flex: 1,
  },
});
