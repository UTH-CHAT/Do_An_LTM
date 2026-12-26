import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AuthProvider } from '@/modules/auth';

/**
 * Khung điều hướng gốc dùng chung (Expo Router — W2-AND-04).
 * Nhóm `(auth)` chứa màn hình đăng nhập; nhóm `(app)` chứa màn hình chính/chat sau đăng nhập.
 */
export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(app)" />
      </Stack>
    </AuthProvider>
  );
}
