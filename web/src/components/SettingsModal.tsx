import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from './Icons';

export interface UserProfile {
  name: string;
  email: string;
  department: string;
}

interface SettingsModalProps {
  open: boolean;
  darkMode: boolean;
  profile: UserProfile;
  onToggleDarkMode: (enabled: boolean) => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onClose: () => void;
}

type SettingsView = 'main' | 'profile' | 'security';

export function SettingsModal({
  open,
  darkMode,
  profile,
  onToggleDarkMode,
  onUpdateProfile,
  onClose,
}: SettingsModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<SettingsView>('main');

  // Form Thông tin cá nhân
  const [nameDraft, setNameDraft] = useState(profile.name);
  const [deptDraft, setDeptDraft] = useState(profile.department);
  const [profileNotice, setProfileNotice] = useState('');

  // Form Đổi mật khẩu
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');

  useEffect(() => {
    if (!open) return;
    setView('main');
    setNameDraft(profile.name);
    setDeptDraft(profile.department);
    setProfileNotice('');
    setCurrentPwd('');
    setNewPwd('');
    setConfirmPwd('');
    setPwdError('');
    setPwdSuccess('');
  }, [open, profile.name, profile.department]);

  useEffect(() => {
    if (!open) return;
    function handleMouseDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (ref.current?.contains(target)) return;
      if (target?.closest('[data-settings-trigger="true"]')) return;
      onClose();
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = nameDraft.trim();
    if (!cleanName) return;
    onUpdateProfile({
      ...profile,
      name: cleanName,
      department: deptDraft.trim() || profile.department,
    });
    setProfileNotice('Đã cập nhật thông tin cá nhân trên giao diện.');
  }

  function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPwdError('');
    setPwdSuccess('');

    if (!currentPwd || !newPwd || !confirmPwd) {
      setPwdError('Vui lòng nhập đầy đủ các trường mật khẩu.');
      return;
    }
    if (newPwd.length < 8) {
      setPwdError('Mật khẩu mới cần tối thiểu 8 ký tự.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('Xác nhận mật khẩu mới không khớp.');
      return;
    }

    setCurrentPwd('');
    setNewPwd('');
    setConfirmPwd('');
    setPwdSuccess('Đã kiểm tra hợp lệ. Tính năng lưu mật khẩu sẽ kết nối API Backend.');
  }

  return (
    <div ref={ref} className="settings-popover" role="dialog" aria-label="Cài đặt">
      {view === 'main' && (
        <>
          <div className="popover-head">
            <strong>Cài đặt</strong>
            <button
              type="button"
              className="icon tiny-icon"
              aria-label="Đóng cài đặt"
              onClick={onClose}
            >
              <Icon name="close" size={16} />
            </button>
          </div>

          <div className="popover-row">
            <span className="popover-label">
              <Icon name={darkMode ? 'moon' : 'sun'} size={18} />
              <span>Chế độ tối</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={darkMode}
              aria-label="Bật hoặc tắt chế độ tối"
              className={`switch${darkMode ? ' on' : ''}`}
              onClick={() => onToggleDarkMode(!darkMode)}
            >
              <span className="switch-knob" />
            </button>
          </div>

          <div className="popover-divider" />

          <button type="button" className="popover-nav" onClick={() => setView('profile')}>
            <Icon name="user" size={18} />
            <span>Thông tin cá nhân</span>
            <Icon name="chevronRight" size={16} className="popover-chevron" />
          </button>

          <button type="button" className="popover-nav" onClick={() => setView('security')}>
            <Icon name="shield" size={18} />
            <span>Bảo mật &amp; Quyền riêng tư</span>
            <Icon name="chevronRight" size={16} className="popover-chevron" />
          </button>
        </>
      )}

      {view === 'profile' && (
        <>
          <div className="popover-head">
            <button
              type="button"
              className="popover-back"
              onClick={() => {
                setProfileNotice('');
                setView('main');
              }}
            >
              <Icon name="arrowLeft" size={16} />
              <strong>Thông tin cá nhân</strong>
            </button>
            <button
              type="button"
              className="icon tiny-icon"
              aria-label="Đóng cài đặt"
              onClick={onClose}
            >
              <Icon name="close" size={16} />
            </button>
          </div>

          <form className="popover-form" onSubmit={handleSaveProfile}>
            <label className="popover-field">
              <span>Họ và tên</span>
              <input
                value={nameDraft}
                onChange={(event) => setNameDraft(event.target.value)}
                placeholder="Nhập họ và tên"
              />
            </label>
            <label className="popover-field">
              <span>Khoa / Đơn vị</span>
              <input
                value={deptDraft}
                onChange={(event) => setDeptDraft(event.target.value)}
                placeholder="Khoa Công nghệ thông tin"
              />
            </label>
            <label className="popover-field">
              <span>Email nội bộ UTH</span>
              <input value={profile.email} disabled />
            </label>
            {profileNotice && <div className="popover-msg ok">{profileNotice}</div>}
            <button type="submit" className="primary popover-submit">
              Lưu thay đổi
            </button>
          </form>
        </>
      )}

      {view === 'security' && (
        <>
          <div className="popover-head">
            <button
              type="button"
              className="popover-back"
              onClick={() => {
                setPwdError('');
                setPwdSuccess('');
                setView('main');
              }}
            >
              <Icon name="arrowLeft" size={16} />
              <strong>Bảo mật &amp; Quyền riêng tư</strong>
            </button>
            <button
              type="button"
              className="icon tiny-icon"
              aria-label="Đóng cài đặt"
              onClick={onClose}
            >
              <Icon name="close" size={16} />
            </button>
          </div>

          <form className="popover-form" onSubmit={handleChangePassword}>
            <div className="popover-subhead">Đổi mật khẩu</div>
            <label className="popover-field">
              <span>Mật khẩu hiện tại</span>
              <input
                type="password"
                value={currentPwd}
                onChange={(event) => setCurrentPwd(event.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </label>
            <label className="popover-field">
              <span>Mật khẩu mới</span>
              <input
                type="password"
                value={newPwd}
                onChange={(event) => setNewPwd(event.target.value)}
                placeholder="Tối thiểu 8 ký tự"
                autoComplete="new-password"
              />
            </label>
            <label className="popover-field">
              <span>Xác nhận mật khẩu mới</span>
              <input
                type="password"
                value={confirmPwd}
                onChange={(event) => setConfirmPwd(event.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                autoComplete="new-password"
              />
            </label>

            {pwdError && <div className="popover-msg err">{pwdError}</div>}
            {pwdSuccess && <div className="popover-msg ok">{pwdSuccess}</div>}

            <button type="submit" className="primary popover-submit">
              Cập nhật mật khẩu
            </button>
          </form>
        </>
      )}
    </div>
  );
}
