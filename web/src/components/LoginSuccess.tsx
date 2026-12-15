import type { AuthenticatedAccount } from '../services/login';
import { Icon } from './Icons';

interface LoginSuccessProps {
  account: AuthenticatedAccount;
  onComplete: () => void;
  onReturn: () => void;
}

export function LoginSuccess({ account, onComplete, onReturn }: LoginSuccessProps) {
  return (
    <div className="login-result-content">
      <div className="login-success-emblem" aria-hidden="true">
        <span className="login-success-ring" />
        <span className="login-success-ring login-success-ring--second" />
        <div className="login-success-icon">
          <Icon name="check" size={47} className="login-success-tick" />
        </div>
      </div>
      <h2 className="login-success-title">Đăng nhập <em>thành công.</em></h2>
      <p className="login-greeting">Xin chào, <strong>{account.displayName || account.identifier}</strong></p>
      <p className="login-redirect">
        {account.role === 'admin' ? 'Đang chuyển đến trang quản trị…' : 'Đang chuyển đến trang chủ…'}
      </p>
      <div className="login-progress" aria-hidden="true">
        <span onAnimationEnd={onComplete} />
      </div>
      <button type="button" className="login-return" onClick={onReturn}>Quay lại đăng nhập</button>
    </div>
  );
}
