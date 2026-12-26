import React, { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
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

const ROBOT_LOGO = require('../chat/assets/uth-robot-logo.png');

const COLORS = {
  primary: '#266263',
  primaryPressed: '#1E4F50',
  surface: '#ECF4F3',
  surfaceBorder: '#D5E5E3',
  checkboxBorder: '#B9D0CD',
  white: '#FFFFFF',
  text: '#243131',
  textMuted: '#687979',
  error: '#B91C1C',
  errorBg: '#FEF2F2',
  errorBorder: '#FECACA',
} as const;

const ARC_DEPTH = 44;
const LOGO_SIZE = 96;

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const { width, height } = useWindowDimensions();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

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
  const isCompact = height < 760;

  const topInset =
    Platform.OS === 'android' ? Math.max(StatusBar.currentHeight ?? 24, 24) : 48;
  const headerHeight = Math.round(
    isCompact
      ? Math.max(170 + topInset, height * 0.27)
      : Math.max(185 + topInset, Math.min(height * 0.32, 300))
  );
  const arcRadius = (width * width) / (8 * ARC_DEPTH) + ARC_DEPTH / 2;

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

  function handleForgotPassword() {
    Alert.alert(
      'Quên mật khẩu',
      'Vui lòng liên hệ quản trị viên hoặc phòng Đào tạo để được cấp lại mật khẩu.'
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.headerBox, { height: headerHeight }]}>
            <View
              style={{
                position: 'absolute',
                top: headerHeight - ARC_DEPTH,
                left: (width - arcRadius * 2) / 2,
                width: arcRadius * 2,
                height: arcRadius + 8,
                borderTopLeftRadius: arcRadius,
                borderTopRightRadius: arcRadius,
                backgroundColor: COLORS.white,
              }}
            />
          </View>

          <View style={styles.body}>
            <View style={styles.logoWrap}>
              <Image
                testID="login-brand-logo"
                accessibilityLabel="Logo UTH CHAT"
                source={ROBOT_LOGO}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>

            <View style={[styles.titleBlock, isCompact && styles.titleBlockCompact]}>
              <Text style={styles.brand}>UTH CHAT</Text>
              <Text style={styles.heading}>Chào mừng trở lại</Text>
              <Text style={styles.subtitle}>Đăng nhập để kết nối</Text>
            </View>

            <View style={[styles.form, isCompact && styles.formCompact]}>
              <View style={[styles.inputWrap, isCompact && styles.inputWrapCompact]}>
                <View style={styles.userIconCircle}>
                  <View style={styles.userIconHead} />
                  <View style={styles.userIconBody} />
                </View>
                <TextInput
                  testID="login-identifier-input"
                  accessibilityLabel="MSSV hoặc tên đăng nhập"
                  style={styles.input}
                  value={identifier}
                  onChangeText={setIdentifier}
                  placeholder="Tài khoản"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                  keyboardType="default"
                  editable={!submitting}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />
              </View>

              <View style={[styles.inputWrap, isCompact && styles.inputWrapCompact]}>
                <TextInput
                  ref={passwordRef}
                  testID="login-password-input"
                  accessibilityLabel="Mật khẩu"
                  style={[styles.input, styles.passwordInput]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Mật khẩu"
                  placeholderTextColor={COLORS.textMuted}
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
                  hitSlop={10}
                  style={styles.toggleButton}
                  onPress={() => setShowPassword((prev) => !prev)}
                  disabled={submitting}
                >
                  <Text style={styles.toggleText}>{showPassword ? 'Ẩn' : 'Hiện'}</Text>
                </Pressable>
              </View>

              <View style={[styles.optionsRow, isCompact && styles.optionsRowCompact]}>
                <Pressable
                  testID="login-remember-switch"
                  accessibilityRole="checkbox"
                  accessibilityLabel="Ghi nhớ đăng nhập"
                  accessibilityState={{ checked: rememberMe, disabled: submitting }}
                  hitSlop={8}
                  style={[styles.rememberBtn, submitting && styles.controlDisabled]}
                  onPress={() => setRememberMe((prev) => !prev)}
                  disabled={submitting}
                >
                  <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
                    {rememberMe ? <Text style={styles.checkmark}>✓</Text> : null}
                  </View>
                  <Text style={styles.rememberLabel}>Ghi nhớ đăng nhập</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={handleForgotPassword}
                  disabled={submitting}
                >
                  <Text style={styles.forgotText}>Quên mật khẩu?</Text>
                </Pressable>
              </View>

              {errorMessage ? (
                <View testID="login-error-box" accessibilityRole="alert" style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              ) : null}

              <View style={[styles.submitShadow, isDisabled && styles.submitButtonDisabled]}>
                <View style={styles.submitClip}>
                  <Pressable
                    testID="login-submit-button"
                    accessibilityRole="button"
                    android_ripple={{ color: 'rgba(255,255,255,0.22)' }}
                    style={({ pressed }) => [
                      styles.submitButton,
                      pressed &&
                        Platform.OS === 'ios' && { backgroundColor: COLORS.primaryPressed },
                    ]}
                    onPress={handleSubmit}
                    disabled={isDisabled}
                  >
                    {submitting ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <Text style={styles.submitText}>
                        {retryCountdown > 0 ? `Thử lại sau ${retryCountdown} giây` : 'Đăng nhập'}
                      </Text>
                    )}
                  </Pressable>
                </View>
              </View>
            </View>

            <View style={styles.spacer} />
            <Text style={styles.footer}>UTH</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  headerBox: {
    width: '100%',
    backgroundColor: COLORS.primary,
    overflow: 'hidden',
  },
  body: {
    flex: 1,
    marginTop: -1,
    backgroundColor: COLORS.white,
  },
  logoWrap: {
    alignSelf: 'center',
    marginTop: -(LOGO_SIZE / 2 + ARC_DEPTH),
    zIndex: 10,
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  titleBlock: {
    alignItems: 'center',
    marginTop: 28,
    paddingHorizontal: 24,
  },
  titleBlockCompact: {
    marginTop: 20,
  },
  brand: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.primary,
    includeFontPadding: false,
  },
  heading: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 18,
    includeFontPadding: false,
  },
  subtitle: {
    fontSize: 15,
    color: COLORS.textMuted,
    marginTop: 8,
    includeFontPadding: false,
  },
  form: {
    marginTop: 40,
    paddingHorizontal: 24,
  },
  formCompact: {
    marginTop: 26,
  },
  inputWrap: {
    height: 56,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 18,
  },
  inputWrapCompact: {
    height: 52,
    marginBottom: 14,
  },
  userIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: COLORS.text,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
    marginRight: 12,
  },
  userIconHead: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: COLORS.text,
    marginBottom: 1.5,
  },
  userIconBody: {
    width: 14,
    height: 7,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    backgroundColor: COLORS.text,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 15,
    color: COLORS.text,
    paddingVertical: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  passwordInput: {
    paddingLeft: 2,
  },
  toggleButton: {
    paddingLeft: 10,
    paddingVertical: 6,
    justifyContent: 'center',
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
    includeFontPadding: false,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 28,
  },
  optionsRowCompact: {
    marginBottom: 20,
  },
  rememberBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  controlDisabled: {
    opacity: 0.6,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: COLORS.checkboxBorder,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  checkmark: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
    includeFontPadding: false,
  },
  rememberLabel: {
    fontSize: 13,
    color: COLORS.text,
    includeFontPadding: false,
  },
  forgotText: {
    fontSize: 13,
    color: COLORS.textMuted,
    includeFontPadding: false,
  },
  errorBox: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
    borderRadius: 10,
    padding: 12,
    marginBottom: 18,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.error,
    includeFontPadding: false,
  },
  submitShadow: {
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
  },
  submitClip: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  submitButton: {
    height: 54,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.6,
    elevation: 0,
    shadowOpacity: 0,
  },
  submitText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
    includeFontPadding: false,
  },
  spacer: {
    flex: 1,
    minHeight: 32,
  },
  footer: {
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.primary,
    paddingBottom: Platform.OS === 'ios' ? 32 : 38,
    includeFontPadding: false,
  },
});