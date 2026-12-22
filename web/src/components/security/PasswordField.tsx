import { useState, type ReactNode } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  autoComplete: 'current-password' | 'new-password';
  error?: string | null;
  disabled?: boolean;
  /** Icon khóa bên trái ô nhập (dùng ở bước Đặt lại mật khẩu). */
  leadingLock?: boolean;
  /** Nội dung đặt ngay dưới ô nhập, trước dòng lỗi (ví dụ liên kết Quên mật khẩu?). */
  below?: ReactNode;
  /** Mô tả bổ sung cho trình đọc màn hình (ví dụ danh sách điều kiện mật khẩu). */
  describedBy?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}

export function PasswordField({
  id,
  label,
  value,
  placeholder,
  autoComplete,
  error,
  disabled,
  leadingLock,
  below,
  describedBy,
  onChange,
  onBlur,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;
  const describedByIds = [error ? errorId : null, describedBy].filter(Boolean).join(' ') || undefined;

  return (
    <div className="pf-field">
      <label htmlFor={id}>{label}</label>
      <div className={leadingLock ? 'pf-input-wrap sec-pwd has-lead' : 'pf-input-wrap sec-pwd'}>
        {leadingLock && <Lock className="sec-pwd-lead" aria-hidden="true" />}
        <input
          id={id}
          className="pf-input"
          type={visible ? 'text' : 'password'}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          spellCheck={false}
          autoCapitalize="off"
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedByIds}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
        <button
          type="button"
          className="sec-pwd-toggle"
          aria-label={visible ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`}
          aria-pressed={visible}
          aria-controls={id}
          title={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          disabled={disabled}
          onClick={() => setVisible((prev) => !prev)}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </div>
      {below}
      {error && (
        <p id={errorId} className="pf-hint is-error">
          {error}
        </p>
      )}
    </div>
  );
}
