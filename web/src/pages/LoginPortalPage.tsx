import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { App as ChatWorkspace } from '@/components/ChatWorkspace';
import { LoginPage } from '@/components/LoginPage';
import type { AuthenticatedAccount } from '@/services/login';
import '@/styles/app.css';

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

    document.title =
      account.role === 'admin' ? 'Trang quản trị | UTH CHAT' : 'Trò chuyện | UTH CHAT';
  }, [account]);

  function handleSuccess(authenticated: AuthenticatedAccount) {
    if (authenticated.role === 'student' && typeof location.state?.friendEmail === 'string') {
      setFriendEmail(location.state.friendEmail);
    }
    setAccount(authenticated);
    const inviteSearch = location.pathname === '/chat' && new URLSearchParams(location.search).has('invite')
      ? location.search
      : '';
    navigate(authenticated.role === 'admin' ? '/admin' : `/chat${inviteSearch}`, { replace: true });
  }

  function handleLogout() {
    setFriendEmail(undefined);
    setAccount(null);
    navigate('/login', { replace: true });
  }

  if (!account) {
    return <LoginPage onSuccess={handleSuccess} />;
  }

  if (account.role === 'admin') {
    return (
      <main className="login-page">
        <section className="login-admin-demo" aria-labelledby="admin-demo-title">
          <h1 id="admin-demo-title" className="login-title">
            Trang quản trị demo
          </h1>
          <p>Xin chào, {account.displayName || account.identifier}.</p>
          <button type="button" className="login-submit" onClick={handleLogout}>
            Đăng xuất
          </button>
        </section>
      </main>
    );
  }

  return <ChatWorkspace initialFriendEmail={friendEmail} onLogout={handleLogout} />;
}
