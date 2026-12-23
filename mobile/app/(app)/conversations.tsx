import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AppButton, Avatar, MessageBubble } from '@/components';
import { colors, spacing, typography } from '@/theme';

/**
 * Route placeholder cho màn hình danh sách hội thoại / chat mẫu (W2-IOS-03 — Nhóm 11).
 * Đang dùng thử các component dùng chung từ `@/components` (W2-IOS-02).
 */
export default function ConversationsRoute() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Avatar name="UTH Chat" />
        <View style={styles.headerText}>
          <Text style={styles.title}>Hội thoại mẫu (Placeholder)</Text>
          <Text style={styles.subtitle}>Hội thoại 101 (1-1) & 103 (Nhóm A, B, C)</Text>
        </View>
      </View>

      <View style={styles.preview}>
        <MessageBubble
          text="Chào nhóm UTH 👋 (component dùng chung)"
          isOwn={false}
          senderName="Tài khoản B"
          sentAtLabel="08:30"
        />
        <MessageBubble
          text="Đã nhận tin mẫu qua stub UI."
          isOwn={true}
          sentAtLabel="08:31"
          status="SENT_SERVER"
        />
      </View>

      <AppButton title="Quay lại" variant="secondary" onPress={() => router.back()} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.xl,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: typography.caption,
    color: colors.textSecondary,
  },
  preview: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.sm,
  },
});
