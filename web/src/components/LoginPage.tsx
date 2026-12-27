import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  loginAdmin,
  loginStudent,
  type AccountRole,
  type AuthenticatedAccount,
} from '../services/login';
import { signOut } from '../services/session';
import { Icon } from './Icons';
import { LoginSuccess } from './LoginSuccess';
import '../styles/login.css';

const universityName = 'Đại học Giao thông vận tải TP. Hồ Chí Minh';
const studentPortalUrl = 'https://portal.ut.edu.vn/';
// TODO: Add the approved recovery flow when its behavior is confirmed.

const accountOptions = [
  { role: 'student', label: 'Sinh viên', icon: 'grad' },
  { role: 'admin', label: 'Quản trị viên', icon: 'shield' },
] as const;

const accountCopy = {
  student: {
    fieldName: 'mssv',
    fieldLabel: 'Mã số sinh viên',
    placeholder: 'Nhập mã số sinh viên',
    submit: 'Đăng nhập',
    headline: 'Chào mừng',
    emphasis: 'trở lại.',
    description: 'Đăng nhập để tiếp tục học tập và theo dõi mọi thông tin của bạn.',
    missing: 'Vui lòng nhập mã số sinh viên và mật khẩu.',
    invalid: 'Mã số sinh viên hoặc mật khẩu không đúng.',
    authenticate: loginStudent,
  },
  admin: {
    fieldName: 'username',
    fieldLabel: 'Tên đăng nhập quản trị',
    placeholder: 'Nhập tên đăng nhập quản trị',
    submit: 'Đăng nhập quản trị',
    headline: 'Khu vực',
    emphasis: 'quản trị.',
    description: 'Đăng nhập để quản lý hệ thống chat nội bộ của trường.',
    missing: 'Vui lòng nhập tên đăng nhập và mật khẩu.',
    invalid: 'Tên đăng nhập hoặc mật khẩu không đúng.',
    authenticate: loginAdmin,
  },
} as const;

type LoginError = { kind: 'missing' | 'invalid' | 'unavailable'; attempt: number };
type LoginSuccessState = { account: AuthenticatedAccount; cardHeight?: number };

interface LoginPageProps {
  initialRole?: AccountRole;
  /** Lý do phải đăng nhập lại, ví dụ phiên đã hết hạn. */
  notice?: string;
  onSuccess: (account: AuthenticatedAccount) => void;
}

export function LoginPage({ onSuccess, initialRole = 'student', notice }: LoginPageProps) {
  const [role, setRole] = useState<AccountRole>(initialRole);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [showRecoveryNotice, setShowRecoveryNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);
  const [result, setResult] = useState<LoginSuccessState | null>(null);
  const [returning, setReturning] = useState(false);
  const [formPresent, setFormPresent] = useState(true);
  const cardRef = useRef<HTMLDivElement>(null);
  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const redirectCanceled = useRef(false);

  useEffect(() => {
    if (!result) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (returning) {
      const finishReturn = window.setTimeout(() => {
        setResult(null);
        setReturning(false);
        window.requestAnimationFrame(() => identifierRef.current?.focus());
      }, reducedMotion ? 0 : 900);
      return () => window.clearTimeout(finishReturn);
    }

    const removeForm = window.setTimeout(() => setFormPresent(false), reducedMotion ? 0 : 1000);
    // The progress animation completes the normal redirect. The timer also covers disabled motion.
    const fallbackRedirect = window.setTimeout(() => {
      if (!redirectCanceled.current) onSuccess(result.account);
    }, reducedMotion ? 3200 : 4200);
    return () => {
      window.clearTimeout(removeForm);
      window.clearTimeout(fallbackRedirect);
    };
  }, [onSuccess, result, returning]);

  const copy = accountCopy[role];
  const errorMessage = error?.kind === 'unavailable'
    ? 'Không thể đăng nhập lúc này. Vui lòng thử lại.'
    : error && copy[error.kind];
  const success = result !== null && !returning;
  const identifierInvalid = error?.kind === 'invalid' || (error?.kind === 'missing' && !identifier.trim());
  const passwordInvalid = error?.kind === 'invalid' || (error?.kind === 'missing' && !password);

  function clearForm() {
    setIdentifier('');
    setPassword('');
    setShowPassword(false);
    setRememberMe(false);
    setShowRecoveryNotice(false);
    setError(null);
  }

  function selectRole(nextRole: AccountRole) {
    if (nextRole === role || submitting || result) return;
    setRole(nextRole);
    clearForm();
  }

  function showError(kind: LoginError['kind']) {
    setError((previous) => ({ kind, attempt: (previous?.attempt ?? 0) + 1 }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || result) return;

    setShowRecoveryNotice(false);
    const cleanIdentifier = identifier.trim();
    if (!cleanIdentifier || !password) {
      showError('missing');
      const missingInput = cleanIdentifier ? passwordRef : identifierRef;
      missingInput.current?.focus();
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const response = await copy.authenticate({ identifier: cleanIdentifier, password, rememberMe });
      if (!response.ok) {
        showError('invalid');
        return;
      }

      const focused = document.activeElement;
      if (focused instanceof HTMLElement && cardRef.current?.contains(focused)) focused.blur();

      setPassword('');
      setShowPassword(false);
      redirectCanceled.current = false;
      setResult({ account: response.account, cardHeight: cardRef.current?.getBoundingClientRect().height });
    } catch {
      showError('unavailable');
    } finally {
      setSubmitting(false);
    }
  }

  function completeLogin() {
    if (result && !returning && !redirectCanceled.current) onSuccess(result.account);
  }

  function returnToLogin() {
    redirectCanceled.current = true;
    // Backend đã mở phiên: không kết thúc thì F5 sẽ tự vào lại.
    signOut();
    clearForm();
    setFormPresent(true);
    setReturning(true);
  }

  return (
    <main className="login-page">
      {!result && (
        <a className="login-home-link" href="/">
          <Icon name="arrowLeft" size={16} /> Trang chủ
        </a>
      )}
      <div
        className={`login-card${success ? ' login-card--success' : ''}${returning ? ' login-card--returning' : ''}`}
        ref={cardRef}
        style={{ minHeight: result?.cardHeight }}
      >
        <div className="login-panel">
          <div className="login-panel-content" inert={result !== null} aria-hidden={result ? true : undefined}>
            {formPresent && (
              <>
                <p className="login-school-mobile">{universityName}</p>

                <form className="login-form" onSubmit={handleSubmit} noValidate>
                  <h1 className="login-title">Đăng nhập</h1>

                  <div className="login-account-types" role="group" aria-label="Loại tài khoản" data-role={role}>
                    {accountOptions.map((option) => (
                      <button
                        key={option.role}
                        type="button"
                        value={option.role}
                        aria-pressed={role === option.role}
                        disabled={submitting}
                        onClick={() => selectRole(option.role)}
                      >
                        <Icon name={option.icon} size={18} />
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="login-fields">
                    <div className="login-field">
                      <label htmlFor="login-identifier">{copy.fieldLabel}</label>
                      <div className="login-input-line">
                        <input
                          key={role}
                          id="login-identifier"
                          name={copy.fieldName}
                          ref={identifierRef}
                          value={identifier}
                          onChange={(event) => {
                            setIdentifier(event.target.value);
                            setError(null);
                          }}
                          placeholder={copy.placeholder}
                          autoComplete="username"
                          autoCapitalize="none"
                          spellCheck={false}
                          required
                          readOnly={submitting}
                          aria-invalid={identifierInvalid}
                          aria-describedby={identifierInvalid ? 'login-error' : undefined}
                        />
                        <Icon name="user" size={19} className="login-field-icon" />
                      </div>
                    </div>

                    <div className="login-field">
                      <label htmlFor="login-password">Mật khẩu</label>
                      <div className="login-input-line">
                        <input
                          id="login-password"
                          name="password"
                          ref={passwordRef}
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(event) => {
                            setPassword(event.target.value);
                            setError(null);
                          }}
                          placeholder="Nhập mật khẩu"
                          autoComplete="current-password"
                          autoCapitalize="none"
                          spellCheck={false}
                          required
                          readOnly={submitting}
                          aria-invalid={passwordInvalid}
                          aria-describedby={passwordInvalid ? 'login-error' : undefined}
                        />
                        <button
                          type="button"
                          className="login-password-toggle"
                          onClick={() => setShowPassword((visible) => !visible)}
                          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          aria-controls="login-password"
                        >
                          <Icon name={showPassword ? 'eyeOff' : 'eye'} size={20} />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="login-options">
                    <label className="login-remember">
                      <input
                        type="checkbox"
                        name="rememberMe"
                        checked={rememberMe}
                        onChange={(event) => setRememberMe(event.target.checked)}
                        disabled={submitting}
                      />
                      <span>Ghi nhớ đăng nhập</span>
                    </label>
                    <button
                      type="button"
                      className="login-forgot"
                      disabled={submitting}
                      onClick={() => {
                        setError(null);
                        setShowRecoveryNotice(true);
                      }}
                    >
                      Quên mật khẩu?
                    </button>
                  </div>

                  <div className="login-error-slot">
                    <div id="login-error" role="alert">
                      {error && <p className="login-error" key={error.attempt}>{errorMessage}</p>}
                    </div>
                    <div role="status" className="login-recovery-notice">
                      {showRecoveryNotice ? 'Chức năng khôi phục mật khẩu chưa khả dụng.' : !error && notice}
                    </div>
                  </div>

                  <button className="login-submit" type="submit" disabled={submitting}>
                    {submitting && <span className="login-spinner" aria-hidden="true" />}
                    {submitting ? 'Đang đăng nhập…' : copy.submit}
                  </button>

                  <div className="login-alternatives">
                    {role === 'student' ? (
                      <>
                        <div className="login-divider">hoặc</div>
                        <a className="login-portal" href={studentPortalUrl} aria-describedby="login-portal-description">
                          <Icon name="grad" size={21} />
                          <span>Đăng nhập bằng tài khoản sinh viên</span>
                          <Icon name="arrowUpRight" size={17} />
                        </a>
                        <p id="login-portal-description" className="login-portal-note">
                          Bạn sẽ được chuyển đến cổng thông tin sinh viên của trường.
                        </p>
                      </>
                    ) : (
                      <p className="login-admin-note">
                        <Icon name="shield" size={22} />
                        <span>Khu vực dành riêng cho quản trị viên được cấp quyền. Nếu bạn là sinh viên, hãy chọn mục Sinh viên.</span>
                      </p>
                    )}
                  </div>
                </form>
              </>
            )}
          </div>
        </div>

        <div className="login-welcome" aria-hidden={result ? true : undefined}>
          <div className="login-welcome-copy">
            <p className="login-school">{universityName}</p>
            <div className="login-welcome-message" key={role}>
              <h2>{copy.headline} <em>{copy.emphasis}</em></h2>
              <p>{copy.description}</p>
            </div>
          </div>
        </div>

        <div className="login-result" role="status" inert={returning}>
          {result && (
            <LoginSuccess account={result.account} onComplete={completeLogin} onReturn={returnToLogin} />
          )}
        </div>
      </div>
    </main>
  );
}
