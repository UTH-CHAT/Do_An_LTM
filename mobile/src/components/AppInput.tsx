import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme';

export interface AppInputProps extends TextInputProps {
  label?: string;
  errorText?: string | null;
}

/**
 * Component dùng chung (W2-IOS-02 — Nhóm 11 phụ trách hoàn thiện giao diện).
 * Khung tối thiểu để cả Android và iOS dùng chung cùng một API ô nhập.
 */
export function AppInput({ label, errorText, style, ...rest }: AppInputProps) {
  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, errorText ? styles.inputError : null, style]}
        {...rest}
      />
      {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  label: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  input: {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: typography.body,
    color: colors.textPrimary,
  },
  inputError: {
    borderColor: colors.danger,
  },
  errorText: {
    fontSize: typography.caption,
    color: colors.danger,
  },
});
