import { useEffect, useRef, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { App as ChatWorkspace } from '@/components/ChatWorkspace';
import { LoginPage } from '@/components/LoginPage';
import { AdminLayout } from '@/layouts/AdminLayout';
import { clearAttachmentPreviews } from '@/services/attachments';
import { canAccessAdmin, type AuthenticatedAccount } from '@/services/login';
import {
  canRestoreSession,
  onSessionEnd,
  restoreSession,
  SessionEndedError,
  signOut,
  type SessionEndReason,
} from '@/services/session';
import '@/styles/app.css';

type PortalContext = { account: AuthenticatedAccount; onLogout: () => void };

const END_MESSAGES: Record<SessionEndReason, string> = {
  expired: 'Phiên đăng nhập đã hết hạn hoặc không còn hiệu lực. Vui lòng đăng nhập lại.',
  'signed-out-elsewhere': 'Bạn đã đăng xuất ở một tab khác.',
  'account-changed': 'Tài khoản đã được đổi ở một tab khác. Vui lòng đăng nhập lại để tiếp tục.',
  'account-unavailable': 'Tài khoản hiện không thể sử dụng. Vui lòng liên hệ quản trị viên.',
};

function isAdminPath(path: string) {
  return /^\/admin(?:\/|$)/i.test(path);
}

export function AdminPortal() {
  const { account, onLogout } = useOutletContext<PortalContext>();
  if (!canAccessAdmin(account)) return <Navigate to="/chat" replace />;
  return <AdminLayout account={account} onLogout={onLogout} />;
}

interface RestoreScreenProps {
  failed: boolean;
  onRetry: () => void;
  onLogin: () => void;
}

function RestoreScreen({ failed, onRetry, onLogin }: RestoreScreenProps) {
  return (
    <main className="login-page">
      {failed ? (
        <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center text-[#f7f2e7]">
          <p role="alert">Không kết nối được tới máy chủ. Bạn chưa bị đăng xuất, hãy thử lại.</p>
          <button type="button" className="login-submit" onClick={onRetry}>Thử lại</button>
          <button type="button" className="underline" onClick={onLogin}>Về trang đăng nhập</button>
        </div>
      ) : (
        <p role="status" className="flex items-center gap-3 text-[#f7f2e7]">
          <span className="login-spinner" aria-hidden="true" />
          Đang tải…
        </p>
      )}
    </main>
  );
}

export function LoginPortalPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [account, setAccount] = useState<AuthenticatedAccount | null>(null);
  const [friendEmail, setFriendEmail] = useState<string>();
  /** Chỉ dùng lúc mở trang. Đang ở trong chat mà mất mạng thì khung chat vẫn giữ nguyên. */
  const [restore, setRestore] = useState<'loading' | 'failed' | 'done'>(() =>
    canRestoreSession() ? 'loading' : 'done',
  );
  const [notice, setNotice] = useState<string>();
  /** Đổi key để trang đăng nhập bắt đầu lại nếu phiên kết thúc khi đang hiện "Đăng nhập thành công". */
  const [loginKey, setLoginKey] = useState(0);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    document.body.classList.remove('dark');

    if (!account) {
      document.title = restore === 'done' ? 'Đăng nhập | UTH CHAT' : 'UTH CHAT';
      return;
    }

    document.title = canAccessAdmin(account) ? 'Trang quản trị | UTH CHAT' : 'Trò chuyện | UTH CHAT';
  }, [account, restore]);

  // Chạy sau khi khung chat của phiên cũ đã gỡ: ảnh của tài khoản trước không được ở lại bộ nhớ.
  useEffect(() => {
    if (account) return clearAttachmentPreviews;
  }, [account]);

  const enterRef = useRef(handleRestored);
  useEffect(() => {
    enterRef.current = handleRestored;
  });

  useEffect(() => {
    if (restore !== 'loading') return;
    let active = true;
    restoreSession().then(
      (restored) => {
        if (active) enterRef.current(restored);
      },
      (error: unknown) => {
        if (!active) return;
        if (error instanceof SessionEndedError) {
          setNotice(END_MESSAGES[error.reason]);
          setRestore('done');
        } else {
          setRestore('failed');
        }
      },
    );
    return () => {
      active = false;
    };
  }, [restore]);

  useEffect(
    () =>
      onSessionEnd((reason) => {
        setNotice(END_MESSAGES[reason]);
        setFriendEmail(undefined);
        setAccount(null);
        setLoginKey((key) => key + 1);
        navigate('/login', { replace: true });
      }),
    [navigate],
  );

  /** Giữ nguyên URL đang đứng. Riêng /login thì đi tiếp như vừa đăng nhập. */
  function handleRestored(restored: AuthenticatedAccount) {
    setRestore('done');
    if (location.pathname === '/login') handleSuccess(restored);
    else setAccount(restored);
  }

  function handleSuccess(authenticated: AuthenticatedAccount) {
    if (authenticated.role === 'student' && typeof location.state?.friendEmail === 'string') {
      setFriendEmail(location.state.friendEmail);
    }
    setNotice(undefined);
    setAccount(authenticated);

    if (canAccessAdmin(authenticated)) {
      if (!isAdminPath(location.pathname)) navigate('/admin', { replace: true });
      return;
    }

    const params = new URLSearchParams(location.search);
    const legacyGroupsRoute =
      location.pathname === '/groups'
      || params.get('tab') === 'groups'
      || params.get('filter') === 'group';
    const nextParams = new URLSearchParams();
    const invite = location.pathname === '/chat' ? params.get('invite') : null;
    if (invite) nextParams.set('invite', invite);
    if (legacyGroupsRoute) nextParams.set('filter', 'group');
    const query = nextParams.toString();
    navigate(`/chat${query ? `?${query}` : ''}`, { replace: true });
  }

  function handleLogout() {
    signOut();
    setFriendEmail(undefined);
    setAccount(null);
    navigate('/login', { replace: true });
  }

  if (restore !== 'done') {
    return (
      <RestoreScreen
        failed={restore === 'failed'}
        onRetry={() => setRestore('loading')}
        // Chỉ đổi màn hình của tab này, không đăng xuất tab nào.
        onLogin={() => setRestore('done')}
      />
    );
  }
  if (!account) return <LoginPage key={loginKey} notice={notice} onSuccess={handleSuccess} initialRole={isAdminPath(location.pathname) ? 'admin' : 'student'} />;
  if (isAdminPath(location.pathname)) {
    return <Outlet context={{ account, onLogout: handleLogout } satisfies PortalContext} />;
  }
  if (canAccessAdmin(account)) return <Navigate to="/admin" replace />;
  if (location.pathname === '/groups') return <Navigate to="/chat?filter=group" replace />;
  return <ChatWorkspace key={account.id ?? account.identifier} account={account} initialFriendEmail={friendEmail} onLogout={handleLogout} />;
}
