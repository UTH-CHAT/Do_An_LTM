import { Redirect } from 'expo-router';

import { useAuth } from '@/modules/auth';

/**
 * Màn hình điều phối theo trạng thái phiên (W2-AND-04):
 * - Chưa đăng nhập -> `/(auth)/login`
 * - Đã đăng nhập   -> `/(app)/conversations`
 */
export default function Index() {
  const { isAuthenticated } = useAuth();

  return <Redirect href={isAuthenticated ? '/(app)/conversations' : '/(auth)/login'} />;
}
