import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { LoginPage } from './components/LoginPage';
import type { AuthenticatedAccount } from './services/login';
import './styles/app.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Không tìm thấy #root');
}

const root = createRoot(rootEl);

function showLogin() {
  const { pathname } = window.location;
  if (pathname !== '/' && !/^\/login\/?$/.test(pathname)) {
    window.history.replaceState(null, '', '/');
  }
  document.title = 'Đăng nhập | UTH CHAT';
  document.body.classList.remove('dark');
  root.render(
    <StrictMode>
      <LoginPage onSuccess={openAccountHome} />
    </StrictMode>,
  );
}

function openAccountHome(account: AuthenticatedAccount) {
  // TODO: Confirm both destinations when integrating the server-issued session.
  const isAdmin = account.role === 'admin';
  window.history.replaceState(null, '', isAdmin ? '/admin' : '/chat');
  document.title = isAdmin ? 'Trang quản trị | UTH CHAT' : 'Trò chuyện | UTH CHAT';
  root.render(
    <StrictMode>
      {isAdmin ? (
        <main className="login-page">
          <section className="login-admin-demo" aria-labelledby="admin-demo-title">
            <h1 id="admin-demo-title" className="login-title">Trang quản trị demo</h1>
            <p>Xin chào, {account.displayName || account.identifier}.</p>
            <button type="button" className="login-submit" onClick={showLogin}>Đăng xuất</button>
          </section>
        </main>
      ) : (
        <App onLogout={showLogin} />
      )}
    </StrictMode>,
  );
}

showLogin();
