import { Redirect, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LoginScreen, useAuth, type AuthSession } from '@/modules/auth';
import { colors, radius, spacing, typography } from '@/theme';

/**
 * Route màn hình Đăng nhập (W2-AND-03 / W2-AND-04 — Nhóm 9).
 * Sau khi đăng nhập thành công, cập nhật AuthContext và chuyển sang `/(app)/conversations`.
 */
export default function LoginRoute() {
  const router = useRouter();
  const { isAuthenticated, logoutNotice, clearLogoutNotice, setSession } = useAuth();

  if (isAuthenticated) {
    return <Redirect href="/(app)/conversations" />;
  }

  function handleLoginSuccess(session: AuthSession) {
    setSession(session);
    router.replace('/(app)/conversations');
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
      {logoutNotice ? (
        <View testID="logout-notice-banner" style={styles.noticeBanner}>
          <Text style={styles.noticeText}>{logoutNotice}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={clearLogoutNotice}
            style={styles.dismissButton}
          >
            <Text style={styles.dismissText}>Đóng</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.content}>
        <LoginScreen onLoginSuccess={handleLoginSuccess} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    flex: 1,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: '#FEF3C7',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    borderRadius: radius.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  noticeText: {
    flex: 1,
    fontSize: typography.caption,
    color: colors.warning,
  },
  dismissButton: {
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  dismissText: {
    fontSize: typography.caption,
    fontWeight: '700',
    color: colors.warning,
  },
});
