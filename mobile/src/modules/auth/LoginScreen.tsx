import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AppApiError } from '../../services/api/errors';
import {
  isAdminOnlyAccount,
  login,
  logout,
  mapLoginErrorToMessage,
  validateAndNormalizeLoginInput,
} from './authService';
import type { AuthSession } from './types';

export interface LoginScreenProps {
  onLoginSuccess: (session: AuthSession) => void;
}

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState(0);

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = setTimeout(() => {
      if (isMountedRef.current) {
        setRetryCountdown((prev) => (prev > 0 ? prev - 1 : 0));
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [retryCountdown]);

  const isDisabled = submitting || retryCountdown > 0;

  async function handleSubmit() {
    if (isDisabled) return;

    setErrorMessage(null);
    const validation = validateAndNormalizeLoginInput(identifier, password);
    if (!validation.ok) {
      setErrorMessage(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      const session = await login({
        identifier: validation.value.identifier,
        password: validation.value.password,
        rememberMe,
      });

      if (!isMountedRef.current) return;

      if (isAdminOnlyAccount(session.user)) {
        await logout();
        if (!isMountedRef.current) return;
        setErrorMessage('Tài khoản quản trị vui lòng đăng nhập trên UTH CHAT Web Admin.');
        return;
      }

      onLoginSuccess(session);
    } catch (err) {
      if (!isMountedRef.current) return;
      if (err instanceof AppApiError && err.code === 'RATE_LIMITED' && err.retryAfterSeconds) {
        setRetryCountdown(err.retryAfterSeconds);
      }
      setErrorMessage(mapLoginErrorToMessage(err));
    } finally {
      if (isMountedRef.current) {
        setSubmitting(false);
      }
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>UTH CHAT</Text>
        <Text style={styles.subtitle}>Đăng nhập bằng tài khoản được cấp</Text>

        <View style={styles.field}>
          <Text style={styles.label}>MSSV / Tên đăng nhập</Text>
          <TextInput
            testID="login-identifier-input"
            accessibilityLabel="MSSV hoặc tên đăng nhập"
            style={styles.input}
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="Ví dụ: 067206000001"
            placeholderTextColor="#94a3b8"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            keyboardType="default"
            editable={!submitting}
            returnKeyType="next"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Mật khẩu</Text>
          <View style={styles.passwordRow}>
            <TextInput
              testID="login-password-input"
              accessibilityLabel="Mật khẩu"
              style={[styles.input, styles.passwordInput]}
              value={password}
              onChangeText={setPassword}
              placeholder="Nhập mật khẩu"
              placeholderTextColor="#94a3b8"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="password"
              editable={!submitting}
              returnKeyType="done"
              onSubmitEditing={handleSubmit}
            />
            <Pressable
              testID="login-toggle-password"
              accessibilityRole="button"
              style={styles.toggleButton}
              onPress={() => setShowPassword((prev) => !prev)}
              disabled={submitting}
            >
              <Text style={styles.toggleText}>{showPassword ? 'Ẩn' : 'Hiện'}</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.rememberRow}>
          <Text style={styles.rememberLabel}>Ghi nhớ đăng nhập</Text>
          <Switch
            testID="login-remember-switch"
            accessibilityLabel="Ghi nhớ đăng nhập"
            value={rememberMe}
            onValueChange={setRememberMe}
            disabled={submitting}
          />
        </View>

        {errorMessage ? (
          <View testID="login-error-box" accessibilityRole="alert" style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        <Pressable
          testID="login-submit-button"
          accessibilityRole="button"
          style={[styles.submitButton, isDisabled && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={isDisabled}
        >
          {submitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.submitText}>
              {retryCountdown > 0 ? `Thử lại sau ${retryCountdown} giây` : 'Đăng nhập'}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 28,
  },
  field: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
    paddingRight: 56,
  },
  toggleButton: {
    position: 'absolute',
    right: 12,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0284c7',
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  rememberLabel: {
    fontSize: 14,
    color: '#334155',
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 14,
    color: '#b91c1c',
  },
  submitButton: {
    backgroundColor: '#0284c7',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
});