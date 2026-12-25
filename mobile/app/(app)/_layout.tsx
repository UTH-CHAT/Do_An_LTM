import { Redirect, Stack } from 'expo-router';

import { useAuth } from '@/modules/auth';

/**
 * Bảo vệ nhóm route sau đăng nhập (W2-AND-04).
 * Nếu không có accessToken trong bộ nhớ (chưa đăng nhập hoặc vừa đăng xuất),
 * điều hướng về `/(auth)/login` để chặn quay lại màn hình chính bằng nút Back hoặc deep link.
 */
export default function AppLayout() {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="conversations" />
      <Stack.Screen name="chat/[id]" />
    </Stack>
  );
}
