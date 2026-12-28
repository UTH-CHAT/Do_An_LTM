import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components';
import { radius, spacing, typography } from '@/theme';

import { chatPalette } from './chatTheme';
import type { IncomingNotification } from './RealtimeChatContext';

export interface InAppNotificationBannerProps {
  notification: IncomingNotification | null;
  onPress: (conversationId: string) => void;
  onDismiss: () => void;
}

/**
 * Banner thông báo trong app khi có tin nhắn mới ở phòng khác (W3-AND-02).
 * Hiển thị nổi phía trên mọi màn hình thuộc nhóm `(app)` và cho phép bấm để mở đúng phòng.
 */
export function InAppNotificationBanner({
  notification,
  onPress,
  onDismiss,
}: InAppNotificationBannerProps) {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(-24)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!notification) return;

    translateY.setValue(-24);
    opacity.setValue(0);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        speed: 20,
        bounciness: 6,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [notification, opacity, translateY]);

  if (!notification) return null;

  const previewText = notification.isGroup
    ? `${notification.senderName}: ${notification.text}`
    : notification.text;

  return (
    <Animated.View
      testID="in-app-notification-banner"
      accessibilityRole="alert"
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          top: insets.top + spacing.sm,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <View style={styles.card}>
        <Pressable
          testID="in-app-notification-press"
          accessibilityRole="button"
          accessibilityLabel={`Tin nhắn mới từ ${notification.conversationName}. Bấm để mở phòng ${notification.conversationId}`}
          onPress={() => onPress(notification.conversationId)}
          style={({ pressed }) => [styles.bodyButton, pressed && styles.bodyPressed]}
        >
          <Avatar name={notification.conversationName} size={42} isOnline={!notification.isGroup} />
          <View style={styles.textWrap}>
            <View style={styles.titleRow}>
              <Text style={styles.title} numberOfLines={1}>
                {notification.conversationName}
              </Text>
              <View style={styles.roomBadge}>
                <Text style={styles.roomBadgeText}>Phòng {notification.conversationId}</Text>
              </View>
            </View>
            <Text style={styles.preview} numberOfLines={2}>
              {previewText}
            </Text>
          </View>
        </Pressable>

        <Pressable
          testID="in-app-notification-dismiss"
          accessibilityRole="button"
          accessibilityLabel="Đóng thông báo"
          onPress={onDismiss}
          hitSlop={8}
          style={({ pressed }) => [styles.closeButton, pressed && styles.closePressed]}
        >
          <Ionicons name="close" size={18} color={chatPalette.inkSecondary} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    zIndex: 100,
    elevation: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: chatPalette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: chatPalette.borderStrong,
    borderLeftWidth: 4,
    borderLeftColor: chatPalette.primary,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
  },
  bodyButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
  },
  bodyPressed: {
    backgroundColor: chatPalette.surfaceTint,
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    flexShrink: 1,
    fontSize: typography.body,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  roomBadge: {
    backgroundColor: chatPalette.surfaceTint,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  roomBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: chatPalette.primaryDeep,
  },
  preview: {
    fontSize: typography.caption + 1,
    color: chatPalette.inkSecondary,
    lineHeight: 18,
  },
  closeButton: {
    width: 36,
    height: 36,
    marginRight: spacing.xs,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closePressed: {
    backgroundColor: chatPalette.surfaceTint,
  },
});
