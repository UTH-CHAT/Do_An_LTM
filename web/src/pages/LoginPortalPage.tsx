import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { App as ChatWorkspace } from '@/components/ChatWorkspace';
import { LoginPage } from '@/components/LoginPage';
import { AdminLayout } from '@/layouts/AdminLayout';
import { canAccessAdmin, clearAccessToken, type AuthenticatedAccount } from '@/services/login';
import '@/styles/app.css';

type PortalContext = { account: AuthenticatedAccount; onLogout: () => void };

function isAdminPath(path: string) {
  return /^\/admin(?:\/|$)/i.test(path);
}

export function AdminPortal() {
  const { account, onLogout } = useOutletContext<PortalContext>();
  if (!canAccessAdmin(account)) return <Navigate to="/chat" replace />;
  return <AdminLayout account={account} onLogout={onLogout} />;
}

export function LoginPortalPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [account, setAccount] = useState<AuthenticatedAccount | null>(null);
  const [friendEmail, setFriendEmail] = useState<string>();

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    document.body.classList.remove('dark');

    if (!account) {
      document.title = 'Đăng nhập | UTH CHAT';
      return;
    }

    document.title = canAccessAdmin(account) ? 'Trang quản trị | UTH CHAT' : 'Trò chuyện | UTH CHAT';
  }, [account]);

  function handleSuccess(authenticated: AuthenticatedAccount) {
    if (authenticated.role === 'student' && typeof location.state?.friendEmail === 'string') {
      setFriendEmail(location.state.friendEmail);
    }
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
    clearAccessToken();
    setFriendEmail(undefined);
    setAccount(null);
    navigate('/login', { replace: true });
  }

  if (!account) return <LoginPage onSuccess={handleSuccess} initialRole={isAdminPath(location.pathname) ? 'admin' : 'student'} />;
  if (isAdminPath(location.pathname)) {
    return <Outlet context={{ account, onLogout: handleLogout } satisfies PortalContext} />;
  }
  if (canAccessAdmin(account)) return <Navigate to="/admin" replace />;
  if (location.pathname === '/groups') return <Navigate to="/chat?filter=group" replace />;
  return <ChatWorkspace key={account.id ?? account.identifier} account={account} initialFriendEmail={friendEmail} onLogout={handleLogout} />;
}
