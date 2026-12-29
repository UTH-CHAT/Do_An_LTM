import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export type ScreenStateType = 'loading' | 'empty' | 'error';

interface StateViewProps {
  type: ScreenStateType;
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

const DEFAULT_CONTENT: Record<
  ScreenStateType,
  { icon: string; title: string; message: string; actionLabel?: string }
> = {
  loading: {
    icon: '',
    title: 'Đang tải dữ liệu...',
    message: 'Vui lòng chờ trong giây lát.',
  },
  empty: {
    icon: '💬',
    title: 'Chưa có dữ liệu',
    message: 'Danh sách hiện đang trống.',
  },
  error: {
    icon: '⚠️',
    title: 'Đã xảy ra lỗi',
    message: 'Không thể kết nối tới máy chủ. Vui lòng thử lại.',
    actionLabel: 'Thử lại',
  },
};

export function StateView({
  type,
  title,
  message,
  actionLabel,
  onAction,
}: StateViewProps) {
  const defaults = DEFAULT_CONTENT[type];
  const displayTitle = title ?? defaults.title;
  const displayMessage = message ?? defaults.message;
  const displayAction = actionLabel ?? defaults.actionLabel;

  return (
    <View style={styles.container}>
      {type === 'loading' ? (
        <ActivityIndicator size="large" color="#007AFF" style={styles.loader} />
      ) : (
        <Text style={styles.icon}>{defaults.icon}</Text>
      )}

      <Text style={styles.title}>{displayTitle}</Text>
      <Text style={styles.message}>{displayMessage}</Text>

      {displayAction && onAction ? (
        <TouchableOpacity
          style={[
            styles.button,
            type === 'error' ? styles.errorButton : styles.primaryButton,
          ]}
          onPress={onAction}
          activeOpacity={0.8}
        >
          <Text style={styles.buttonText}>{displayAction}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 32,
    backgroundColor: '#FFFFFF',
  },
  loader: {
    marginBottom: 16,
  },
  icon: {
    fontSize: 40,
    marginBottom: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 6,
  },
  message: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  button: {
    paddingHorizontal: 24,
    paddingVertical: 11,
    borderRadius: 10,
    minWidth: 140,
    alignItems: 'center',
  },
  primaryButton: {
    backgroundColor: '#007AFF',
  },
  errorButton: {
    backgroundColor: '#DC2626',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
