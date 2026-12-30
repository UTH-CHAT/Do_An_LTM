import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, BackHandler, StyleSheet, View } from 'react-native';

import { AppBottomTabBar } from '@/components';
import {
  getCurrentUser,
  ProfileScreen,
  useAuth,
  type CurrentUser,
} from '@/modules/auth';
import { AppApiError } from '@/services/api/errors';

function formatProfileError(error: unknown): string {
  if (!(error instanceof AppApiError)) {
    return 'Không thể tải thông tin tài khoản lúc này. Vui lòng thử lại sau.';
  }

  if (error.kind === 'timeout' || error.kind === 'network') {
    return 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.';
  }
  if (error.kind === 'invalid_response') {
    const trace = error.requestId ? ` (Mã tra soát: ${error.requestId})` : '';
    return `Phản hồi hồ sơ từ máy chủ không hợp lệ.${trace}`;
  }
  if (error.code === 'MAINTENANCE') {
    return error.retryAfterSeconds
      ? `Hệ thống đang bảo trì. Vui lòng thử lại sau khoảng ${error.retryAfterSeconds} giây.`
      : 'Hệ thống đang bảo trì. Vui lòng thử lại sau.';
  }
  if (error.code === 'RATE_LIMITED') {
    return 'Đã vượt giới hạn yêu cầu. Vui lòng thử lại sau.';
  }
  if (error.status === 401) {
    return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.';
  }

  const trace = error.requestId ? ` (Mã tra soát: ${error.requestId})` : '';
  return `${error.message || 'Không thể tải thông tin tài khoản lúc này.'}${trace}`;
}

/**
 * Route màn hình cá nhân (W3-AND-04):
 * - Gọi `GET /api/v1/users/me` qua `getCurrentUser()` (tự refresh token nhờ W3-AND-03).
 * - Hiển thị tên, MSSV/tên đăng nhập, vai trò, mã tài khoản, nút đăng xuất và thanh tab dưới cùng.
 */
export default function ProfileRoute() {
  const router = useRouter();
  const { user, isLoggingOut, logout } = useAuth();

  const [liveUser, setLiveUser] = useState<CurrentUser | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeRef = useRef(true);
  const requestSeqRef = useRef(0);
  const hasAnyUserRef = useRef(false);
  hasAnyUserRef.current = liveUser !== null || user !== null;

  const loadProfile = useCallback(async (mode: 'initial' | 'refresh' | 'retry') => {
    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;
    setError(null);

    if (mode === 'refresh') {
      setIsRefreshing(true);
    } else if (!hasAnyUserRef.current) {
      setIsLoading(true);
    } else {
      setIsSyncing(true);
    }

    try {
      const profile = await getCurrentUser();
      if (!activeRef.current || requestSeqRef.current !== seq) return;
      setLiveUser(profile);
      setError(null);
    } catch (err: unknown) {
      if (!activeRef.current || requestSeqRef.current !== seq) return;
      setError(formatProfileError(err));
    } finally {
      if (!activeRef.current || requestSeqRef.current !== seq) return;
      setIsLoading(false);
      setIsSyncing(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      activeRef.current = true;
      void loadProfile('initial');
      return () => {
        activeRef.current = false;
        requestSeqRef.current += 1;
      };
    }, [loadProfile]),
  );

  // Nút Back của Android ở tab Cá nhân quay về tab Trò chuyện.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (isLoggingOut) return true;
        router.replace('/(app)/conversations');
        return true;
      });
      return () => subscription.remove();
    }, [isLoggingOut, router]),
  );

  const performLogout = useCallback(async () => {
    await logout();
    router.replace('/(auth)/login');
  }, [logout, router]);

  const handleLogoutPress = useCallback(() => {
    if (isLoggingOut) return;
    Alert.alert(
      'Đăng xuất',
      'Bạn có chắc muốn đăng xuất khỏi UTH CHAT trên thiết bị này?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Đăng xuất',
          style: 'destructive',
          onPress: () => {
            void performLogout();
          },
        },
      ],
    );
  }, [isLoggingOut, performLogout]);

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <ProfileScreen
          user={liveUser ?? user}
          loading={isLoading}
          syncing={isSyncing}
          refreshing={isRefreshing}
          error={error}
          isFromCache={liveUser === null && user !== null}
          isLoggingOut={isLoggingOut}
          onRefresh={() => {
            void loadProfile('refresh');
          }}
          onRetry={() => {
            void loadProfile('retry');
          }}
          onLogout={handleLogoutPress}
        />
      </View>
      <AppBottomTabBar activeTab="profile" />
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