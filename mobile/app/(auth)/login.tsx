import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components';
import { colors, spacing, typography } from '@/theme';

/**
 * Route placeholder cho luồng Đăng nhập (W2-AND-03 / W2-AND-04 — Nhóm 9).
 * Sau khi merge nhánh `origin/feat/W2-AND-03-login`, thay nội dung bằng:
 * `<LoginScreen onLoginSuccess={() => router.replace('/(app)/conversations')} />`
 */
export default function LoginRoute() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Đăng nhập (Placeholder)</Text>
      <Text style={styles.description}>
        Route sẵn sàng gắn `LoginScreen` từ `src/modules/auth` (nhánh `feat/W2-AND-03-login`).
      </Text>
      <AppButton title="Quay lại" variant="secondary" onPress={() => router.back()} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  description: {
    fontSize: typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
