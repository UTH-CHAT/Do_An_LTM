import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components';
import { colors, radius, spacing, typography } from '@/theme';

/**
 * Màn hình điều phối tạm thời để kiểm tra khung React Native + Expo Router (W2-AND-02, W2-AND-04).
 * Khi merge xong `feat/W2-AND-03-login`, màn hình này sẽ kiểm tra trạng thái phiên và chuyển hướng:
 * - Chưa đăng nhập -> `/(auth)/login`
 * - Đã đăng nhập   -> `/(app)/conversations`
 */
export default function Index() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>UTH CHAT — Mobile</Text>
        <Text style={styles.subtitle}>
          Khung React Native (Expo) dùng chung cho Nhóm 9 (Android) và Nhóm 11 (iOS).
        </Text>

        <View style={styles.actions}>
          <AppButton
            title="Đi tới Đăng nhập (W2-AND-03)"
            onPress={() => router.push('/(auth)/login')}
          />
          <AppButton
            title="Đi tới Hội thoại mẫu (W2-IOS-03)"
            variant="secondary"
            onPress={() => router.push('/(app)/conversations')}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  actions: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
});
