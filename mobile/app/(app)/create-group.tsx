import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';

import { getAccessToken, useAuth } from '@/modules/auth';
import {
  CreateGroupScreen,
  createGroupConversation,
  searchUsers,
  useRealtimeChat,
  type CreateGroupPayload,
  type DirectoryUser,
} from '@/modules/chat';
import { AppApiError } from '@/services/api/errors';

const MIN_SEARCH_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

function formatApiError(error: unknown, fallback: string): string {
  if (error instanceof AppApiError) {
    if (error.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    }
    return error.message || fallback;
  }
  return fallback;
}

/**
 * Route tạo nhóm mới trên mobile (W3-AND-11).
 * Đã nối API `W3-BE-07`:
 * - Tìm kiếm người dùng: `GET /api/v1/users/search?q=...&limit=20`
 * - Tạo nhóm: `POST /api/v1/conversations/group`
 */
export default function CreateGroupRoute() {
  const router = useRouter();
  const { user } = useAuth();
  const { refreshConversations } = useRealtimeChat();

  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<DirectoryUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [searchRetryTick, setSearchRetryTick] = useState(0);

  const searchRequestSeqRef = useRef(0);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(app)/conversations');
    }
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (isSubmitting) return true;
        handleBack();
        return true;
      });
      return () => subscription.remove();
    }, [handleBack, isSubmitting]),
  );

  useEffect(() => {
    const keyword = searchQuery.trim();
    if (keyword.length < MIN_SEARCH_LENGTH) {
      searchRequestSeqRef.current += 1;
      setResults([]);
      setSearchError(null);
      setIsLoadingUsers(false);
      return;
    }

    const requestId = searchRequestSeqRef.current + 1;
    searchRequestSeqRef.current = requestId;
    setIsLoadingUsers(true);
    setSearchError(null);

    const timer = setTimeout(() => {
      const token = getAccessToken();
      if (!token) {
        if (searchRequestSeqRef.current === requestId) {
          setResults([]);
          setIsLoadingUsers(false);
          setSearchError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        }
        return;
      }

      void searchUsers(keyword, { bearerToken: token, limit: 20 })
        .then((users) => {
          if (searchRequestSeqRef.current !== requestId) return;
          setResults(users);
          setSearchError(null);
        })
        .catch((error: unknown) => {
          if (searchRequestSeqRef.current !== requestId) return;
          setResults([]);
          setSearchError(formatApiError(error, 'Không thể tìm kiếm người dùng. Vui lòng thử lại.'));
        })
        .finally(() => {
          if (searchRequestSeqRef.current !== requestId) return;
          setIsLoadingUsers(false);
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [searchQuery, searchRetryTick]);

  const handleRetrySearch = useCallback(() => {
    setSearchRetryTick((tick) => tick + 1);
  }, []);

  async function handleCreateGroup(payload: CreateGroupPayload) {
    const token = getAccessToken();
    if (!token) {
      setSubmitError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const created = await createGroupConversation(
        {
          name: payload.name,
          memberIds: payload.memberIds,
        },
        token,
      );
      await refreshConversations();
      router.replace({
        pathname: '/(app)/chat/[id]',
        params: { id: created.id },
      });
    } catch (error: unknown) {
      setSubmitError(formatApiError(error, 'Không thể tạo nhóm. Vui lòng thử lại.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <CreateGroupScreen
      users={results}
      currentUserId={user?.id}
      isLoadingUsers={isLoadingUsers}
      searchError={searchError}
      isSubmitting={isSubmitting}
      submitError={submitError}
      minSearchLength={MIN_SEARCH_LENGTH}
      onSearchQueryChange={setSearchQuery}
      onRetrySearch={handleRetrySearch}
      onBack={handleBack}
      onCreateGroup={(payload) => {
        void handleCreateGroup(payload);
      }}
    />
  );
}
