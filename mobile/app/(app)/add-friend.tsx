import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { getAccessToken } from '@/modules/auth';
import { AddFriendScreen } from '@/modules/friends';

export default function AddFriendRoute() {
  const router = useRouter();
  const getBearerToken = useCallback(() => getAccessToken() ?? '', []);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(app)/conversations');
    }
  }, [router]);

  return (
    <AddFriendScreen
      getBearerToken={getBearerToken}
      onBack={handleBack}
    />
  );
}