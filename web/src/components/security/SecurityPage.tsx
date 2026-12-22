import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Lock, ShieldCheck } from 'lucide-react';
import { passwordApiMode, setFixtureAccount } from '@/services/passwordSecurity';
import { ChangePasswordPanel } from './ChangePasswordPanel';
import { ForgotPasswordFlow } from './ForgotPasswordFlow';
import { PasswordSuccess } from './SecurityParts';
import '../profile/profile.css';
import './security.css';

interface SecurityPageProps {
  /** Định danh tài khoản đang đăng nhập; chỉ fixture DEV dùng để kiểm mật khẩu hiện tại qua mock đăng nhập. */
  accountIdentifier: string;
  /** Email trường đã liên kết với tài khoản đang đăng nhập (dùng cho luồng quên mật khẩu). */
  email: string;
  onBack: () => void;
  /** Báo cho khung ứng dụng biết có dữ liệu đang nhập dở để cảnh báo trước khi rời trang. */
  onDirtyChange: (dirty: boolean) => void;
  /** Backend đã thu hồi phiên (đổi/đặt lại mật khẩu thành công): khung ứng dụng không giữ phiên cũ. */
  onSessionRevoked: () => void;
  /** Kết thúc phiên phía Web và quay về trang đăng nhập. */
  onRelogin: () => void;
}

type Section = 'password' | 'privacy';
type PasswordView = 'change' | 'forgot';

const LEAVE_FLOW_MESSAGE = 'Bạn đang nhập dở. Rời khỏi đây sẽ xóa dữ liệu vừa nhập. Tiếp tục?';

export function SecurityPage({
  accountIdentifier,
  email,
  onBack,
  onDirtyChange,
  onSessionRevoked,
  onRelogin,
}: SecurityPageProps) {
  const idPrefix = useId();

  useEffect(() => {
    if (passwordApiMode !== 'fixture') return;
    setFixtureAccount(accountIdentifier);
    return () => setFixtureAccount(null);
  }, [accountIdentifier]);
  const [section, setSection] = useState<Section>('password');
  const [view, setView] = useState<PasswordView>('change');
  const [completed, setCompleted] = useState<'change' | 'reset' | null>(null);
  const dirtyRef = useRef(false);

  const handleDirtyChange = useCallback(
    (dirty: boolean) => {
      dirtyRef.current = dirty;
      onDirtyChange(dirty);
    },
    [onDirtyChange],
  );

  function confirmDiscard() {
    if (!dirtyRef.current) return true;
    if (!window.confirm(LEAVE_FLOW_MESSAGE)) return false;
    handleDirtyChange(false);
    return true;
  }

  function selectSection(next: Section) {
    if (completed) return;
    // Bấm lại "Đổi mật khẩu" khi đang ở luồng quên mật khẩu thì quay về form đổi mật khẩu.
    if (next === section && (next !== 'password' || view === 'change')) return;
    if (!confirmDiscard()) return;
    handleDirtyChange(false);
    setSection(next);
    setView('change');
  }

  function handleCompleted(kind: 'change' | 'reset') {
    handleDirtyChange(false);
    setCompleted(kind);
    onSessionRevoked();
  }

  const navItems: Array<{ id: Section; label: string; icon: typeof Lock }> = [
    { id: 'password', label: 'Đổi mật khẩu', icon: Lock },
    { id: 'privacy', label: 'Quyền riêng tư', icon: ShieldCheck },
  ];

  return (
    <section className="pf-scope profile-page security-page" aria-labelledby={`${idPrefix}-title`}>
      <header className="profile-header">
        <button type="button" className="profile-back" aria-label="Quay lại" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
        </button>
        <h1 id={`${idPrefix}-title`}>Bảo mật &amp; Quyền riêng tư</h1>
      </header>

      <div className="profile-scroll">
        <div className="profile-grid">
          <nav className="pf-card sec-nav" aria-labelledby={`${idPrefix}-nav-title`}>
            <h2 id={`${idPrefix}-nav-title`} className="sec-nav-title">
              Bảo mật
            </h2>
            <ul>
              {navItems.map(({ id, label, icon: ItemIcon }) => {
                const active = section === id;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      className={active ? 'sec-nav-item is-active' : 'sec-nav-item'}
                      aria-current={active ? 'page' : undefined}
                      disabled={Boolean(completed) && !active}
                      onClick={() => selectSection(id)}
                    >
                      <span className="sec-nav-icon" aria-hidden="true">
                        <ItemIcon />
                      </span>
                      <span className="sec-nav-label">{label}</span>
                      <ChevronRight className="sec-nav-chevron" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="pf-card sec-content">
            {completed ? (
              <PasswordSuccess kind={completed} mock={passwordApiMode === 'fixture'} onRelogin={onRelogin} />
            ) : section === 'privacy' ? (
              <div className="sec-panel" aria-labelledby={`${idPrefix}-privacy-title`} role="region">
                <h2 id={`${idPrefix}-privacy-title`} className="profile-editor-title">
                  Quyền riêng tư
                </h2>
                <div className="sec-empty">
                  <span className="sec-empty-icon" aria-hidden="true">
                    <ShieldCheck />
                  </span>
                  <p>Chưa có tùy chọn quyền riêng tư nào được hỗ trợ.</p>
                  <p className="sec-muted">Các thiết lập quyền riêng tư sẽ xuất hiện tại đây khi hệ thống hỗ trợ.</p>
                </div>
              </div>
            ) : view === 'change' ? (
              <ChangePasswordPanel
                idPrefix={idPrefix}
                onForgotPassword={() => {
                  // Người dùng chủ động chọn quên mật khẩu: bỏ các mật khẩu đang nhập, không hỏi lại.
                  handleDirtyChange(false);
                  setView('forgot');
                }}
                onSuccess={() => handleCompleted('change')}
                onSessionExpired={onRelogin}
                onDirtyChange={handleDirtyChange}
              />
            ) : (
              <ForgotPasswordFlow
                idPrefix={idPrefix}
                email={email}
                onExit={() => {
                  handleDirtyChange(false);
                  setView('change');
                }}
                onSuccess={() => handleCompleted('reset')}
                onDirtyChange={handleDirtyChange}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
