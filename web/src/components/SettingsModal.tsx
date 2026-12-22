import { useEffect, useRef } from 'react';
import { Icon } from './Icons';

export interface UserProfile {
  name: string;
  email: string;
  department: string;
}

interface SettingsModalProps {
  open: boolean;
  darkMode: boolean;
  onToggleDarkMode: (enabled: boolean) => void;
  /** Mở trang Thông tin cá nhân dùng chung với menu Avatar. */
  onOpenProfile: () => void;
  /** Mở trang Bảo mật & Quyền riêng tư trong vùng nội dung chính (không mở popup). */
  onOpenSecurity: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  darkMode,
  onToggleDarkMode,
  onOpenProfile,
  onOpenSecurity,
  onClose,
}: SettingsModalProps) {
  const ref = useRef<HTMLDivElement>(null);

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

  return (
    <div ref={ref} className="settings-popover" role="dialog" aria-label="Cài đặt">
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

      <button type="button" className="popover-nav" onClick={onOpenProfile}>
        <Icon name="user" size={18} />
        <span>Thông tin cá nhân</span>
        <Icon name="chevronRight" size={16} className="popover-chevron" />
      </button>

      <button type="button" className="popover-nav" onClick={onOpenSecurity}>
        <Icon name="shield" size={18} />
        <span>Bảo mật &amp; Quyền riêng tư</span>
        <Icon name="chevronRight" size={16} className="popover-chevron" />
      </button>
    </div>
  );
}
