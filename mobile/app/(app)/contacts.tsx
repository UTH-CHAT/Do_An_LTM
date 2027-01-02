import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Alert, BackHandler, StyleSheet, View } from 'react-native';

import { AppBottomTabBar } from '@/components';
import { FriendsListScreen, MOCK_FRIENDS, type FriendItem } from '@/modules/friends';

/**
 * Route màn hình Danh bạ / Danh sách bạn bè (`W4-AND-01`).
 * Hiện dùng dữ liệu mẫu để dựng giao diện trước; khi Backend merge `W4-BE-02` sẽ nối API thật.
 */
export default function ContactsRoute() {
  const router = useRouter();

  // Nút Back của Android ở tab Danh bạ quay về tab Trò chuyện.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        router.replace('/(app)/conversations');
        return true;
      });
      return () => subscription.remove();
    }, [router]),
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
          friends={MOCK_FRIENDS}
          pendingRequestsCount={2}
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
