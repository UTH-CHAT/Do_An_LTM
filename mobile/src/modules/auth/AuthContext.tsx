import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import { AppApiError } from '../../services/api/errors';
import { wsService } from '../../services/realtime/websocket';
import {
  getCurrentUser,
  logout as logoutRequest,
  restoreSession,
  subscribeSessionInvalidated,
} from './authService';
import {
  getAccessToken,
  getCurrentUserSnapshot,
  getSessionGeneration,
} from './tokenStorage';
import type { AuthSession, CurrentUser } from './types';

export interface AuthContextValue {
  user: CurrentUser | null;
  isAuthenticated: boolean;
  isHydrating: boolean;
  isLoggingOut: boolean;
  logoutNotice: string | null;
  setSession: (session: AuthSession) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<{ serverRevoked: boolean; secureStoreCleared: boolean }>;
  clearLogoutNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Quản lý trạng thái phiên đăng nhập cho điều hướng (W2-AND-04).
 * Nguồn sự thật về token vẫn nằm ở `tokenStorage` (RAM cho accessToken,
 * RAM hoặc SecureStore cho refreshToken theo rememberMe của W2-AND-03).
 */
export function AuthProvider({ children }: PropsWithChildren) {
  const [accessToken, setAccessToken] = useState<string | null>(() => getAccessToken());
  const [user, setUser] = useState<CurrentUser | null>(() => getCurrentUserSnapshot());
  const [isHydrating, setIsHydrating] = useState<boolean>(() => getAccessToken() === null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);
  const logoutInFlightRef = useRef(false);
  
  const syncFromStorage = useCallback(() => {
    setAccessToken(getAccessToken());
    setUser(getCurrentUserSnapshot());
  }, []);

  // W3-AND-05: Khi mở lại app, tự khôi phục phiên nếu đã chọn "Ghi nhớ đăng nhập".
  useEffect(() => {
    if (getAccessToken() !== null) {
      setIsHydrating(false);
      return;
    }

    let active = true;
    void restoreSession()
      .then((session) => {
        if (!active || !session) return;
        syncFromStorage();
      })
      .finally(() => {
        if (active) {
          setIsHydrating(false);
        }
      });

    return () => {
      active = false;
    };
  }, [syncFromStorage]);

  useEffect(() => {
    return subscribeSessionInvalidated((err) => {
      wsService.disconnect();
      syncFromStorage();
      if (err.code === 'REFRESH_TOKEN_INVALID') {
        setLogoutNotice('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      } else {
        setLogoutNotice('Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.');
      }
    });
  }, [syncFromStorage]);

  const setSession = useCallback((session: AuthSession) => {
    const token = getAccessToken();
    if (!token) {
      setAccessToken(null);
      setUser(null);
      return;
    }

    setLogoutNotice(null);
    setAccessToken(token);
    setUser(getCurrentUserSnapshot() ?? session.user);
  }, []);

  const refreshUser = useCallback(async () => {
    const startGeneration = getSessionGeneration();
    if (!getAccessToken()) {
      return;
    }

    try {
      const profile = await getCurrentUser();
      if (getSessionGeneration() !== startGeneration || !getAccessToken()) {
        return;
      }
      setUser(profile);
    } catch (err) {
      if (getSessionGeneration() !== startGeneration) {
        // Phiên đã bị xóa bởi authService (refresh thất bại / SESSION_REVOKED / SESSION_UNAVAILABLE) hoặc logout.
        syncFromStorage();
        if (
          err instanceof AppApiError &&
          (err.code === 'SESSION_REVOKED' || err.code === 'SESSION_UNAVAILABLE')
        ) {
          setLogoutNotice('Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.');
        }
        return;
      }

      // Lỗi mạng/timeout/5xx: giữ nguyên phiên hiện tại theo API contract v0.4.
    }
  }, [syncFromStorage]);

  const logout = useCallback(async () => {
    if (logoutInFlightRef.current) {
      return { serverRevoked: false, secureStoreCleared: false };
    }

    logoutInFlightRef.current = true;
    setIsLoggingOut(true);

    try {
      wsService.disconnect();
      const result = await logoutRequest();
      if (!result.secureStoreCleared) {
        setLogoutNotice(
          'Đã đăng xuất khỏi màn hình hiện tại, nhưng chưa thể xóa sạch dữ liệu lưu trên thiết bị.',
        );
      } else if (!result.serverRevoked) {
        setLogoutNotice('Đã đăng xuất trên thiết bị. Chưa xác nhận thu hồi phiên trên máy chủ.');
      } else {
        setLogoutNotice(null);
      }
      return result;
    } finally {
      syncFromStorage();
      setIsLoggingOut(false);
      logoutInFlightRef.current = false;
    }
  }, [syncFromStorage]);

  const clearLogoutNotice = useCallback(() => {
    setLogoutNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: accessToken !== null,
      isHydrating,
      isLoggingOut,
      logoutNotice,
      setSession,
      refreshUser,
      logout,
      clearLogoutNotice,
    }),
    [
      user,
      accessToken,
      isHydrating,
      isLoggingOut,
      logoutNotice,
      setSession,
      refreshUser,
      logout,
      clearLogoutNotice,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider.');
  }
  return value;
}