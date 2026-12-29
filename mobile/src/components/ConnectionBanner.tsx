import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { RealtimeStatus } from '@/services/realtime/websocket';
import { radius, spacing, statusColors, typography } from '@/theme';

export interface ConnectionBannerProps {
  status?: RealtimeStatus;
  errorMessage?: string | null;
  isOffline?: boolean;
  onReconnect?: () => void;
  /** Ví dụ `conversations` → `conversations-realtime-status`, `conversations-reconnect-button`. */
  testIDPrefix: string;
}

const AUTH_REQUIRED_TEXT = 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.';

/**
 * Thanh báo trạng thái kết nối realtime (chỉ hiển thị).
 * Ưu tiên: auth-required > (offline | failed) > connecting/reconnecting > ready (ẩn).
 */
export function ConnectionBanner({
  status,
  errorMessage,
  isOffline = false,
  onReconnect,
  testIDPrefix,
}: ConnectionBannerProps) {
  if (!status) return null;

  let tone: 'warning' | 'error';
  let text: string;
  let detail: string | null = null;
  let showReconnect = false;

  if (status === 'auth-required') {
    tone = 'error';
    text = AUTH_REQUIRED_TEXT;
  } else if (isOffline || status === 'failed') {
    tone = 'error';
    text = 'Mất kết nối';
    showReconnect = true;
    if (status === 'failed' && errorMessage) detail = errorMessage;
  } else if (status === 'connecting' || status === 'reconnecting') {
    tone = 'warning';
    text = 'Đang kết nối';
  } else {
    return null;
  }

  const isError = tone === 'error';

  return (
    <View
      testID={`${testIDPrefix}-realtime-status`}
      accessibilityRole="text"
      style={[styles.bar, isError ? styles.barError : styles.barWarning]}
    >
      <View style={styles.left}>
        <View style={[styles.dot, isError ? styles.dotError : styles.dotWarning]} />
        <View style={styles.textWrap}>
          <Text
            style={[styles.text, isError ? styles.textError : styles.textWarning]}
            numberOfLines={2}
          >
            {text}
          </Text>
          {detail ? (
            <Text
              style={[styles.detail, isError ? styles.textError : styles.textWarning]}
              numberOfLines={2}
            >
              {detail}
            </Text>
          ) : null}
        </View>
      </View>
      {showReconnect && onReconnect ? (
        <Pressable
          testID={`${testIDPrefix}-reconnect-button`}
          accessibilityRole="button"
          onPress={onReconnect}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonText}>Kết nối lại</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  barWarning: {
    backgroundColor: statusColors.warningBackground,
    borderBottomColor: statusColors.warningBorder,
  },
  barError: {
    backgroundColor: statusColors.errorBackground,
    borderBottomColor: statusColors.errorBorder,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
  },
  dotWarning: { backgroundColor: statusColors.warningDot },
  dotError: { backgroundColor: statusColors.errorDot },
  textWrap: {
    flex: 1,
  },
  text: {
    fontSize: typography.caption,
    fontWeight: '500',
  },
  detail: {
    fontSize: typography.caption,
    marginTop: 2,
  },
  textWarning: { color: statusColors.warningText },
  textError: { color: statusColors.errorText },
  button: {
    backgroundColor: statusColors.actionBackground,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  buttonPressed: {
    opacity: 0.72,
  },
  buttonText: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: statusColors.actionText,
  },
});

