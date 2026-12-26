import React from 'react';
import { Alert } from 'react-native';
import { LoginScreen, type AuthSession } from '../../src/modules/auth';

export default function LoginRoute() {
  const handleLoginSuccess = (session: AuthSession) => {
    Alert.alert('Đăng nhập thành công', `Xin chào ${session.user.displayName}`);
  };

  return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
}