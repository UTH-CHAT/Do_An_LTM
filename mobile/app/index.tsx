import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/modules/auth';
import { colors } from '@/theme';

/**
 * Màn hình điều phối theo trạng thái phiên (W2-AND-04 / W3-AND-05):
 * - Đang khôi phục phiên từ SecureStore -> hiển thị vòng chờ ngắn
 * - Chưa đăng nhập -> `/(auth)/login`
 * - Đã đăng nhập   -> `/(app)/conversations`
 */
export default function Index() {
  const { isAuthenticated, isHydrating } = useAuth();

  if (isHydrating) {
    return (
      <View testID="auth-hydrating-view" style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return <Redirect href={isAuthenticated ? '/(app)/conversations' : '/(auth)/login'} />;
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
});
