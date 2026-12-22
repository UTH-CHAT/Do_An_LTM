import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import {
  PASSWORD_MAX_LENGTH,
  passwordApi,
  passwordApiMode,
  toPasswordApiError,
  validateConfirmPassword,
  validateNewPassword,
} from '@/services/passwordSecurity';
import { PasswordField } from './PasswordField';
import { FormAlert, MockNotice, PasswordRules } from './SecurityParts';

interface ChangePasswordPanelProps {
  idPrefix: string;
  onForgotPassword: () => void;
  onSuccess: () => void;
  onSessionExpired: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

type FieldKey = 'current' | 'next' | 'confirm';
type ServerErrors = Partial<Record<FieldKey | 'form', string>>;

export function ChangePasswordPanel({
  idPrefix,
  onForgotPassword,
  onSuccess,
  onSessionExpired,
  onDirtyChange,
}: ChangePasswordPanelProps) {
  // Không bao giờ điền sẵn mật khẩu hiện tại từ dữ liệu tài khoản.
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState<Record<FieldKey, boolean>>({ current: false, next: false, confirm: false });
  const [serverErrors, setServerErrors] = useState<ServerErrors>({});
  const [sessionExpired, setSessionExpired] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  const nextError = validateNewPassword(next);
  const confirmError = validateConfirmPassword(next, confirm);
  const hasInput = Boolean(current || next || confirm);
  const canSave = Boolean(current) && !nextError && !confirmError && !submitting && !sessionExpired;

  useEffect(() => {
    onDirtyChange(hasInput);
  }, [hasInput, onDirtyChange]);

  function update(field: FieldKey, value: string) {
    if (field === 'current') setCurrent(value);
    if (field === 'next') setNext(value);
    if (field === 'confirm') setConfirm(value);
    setServerErrors((prev) => {
      const nextErrors = { ...prev, form: undefined, [field]: undefined };
      // Đổi mật khẩu mới thì lỗi "không khớp" phía máy chủ cũng không còn đúng.
      if (field === 'next') nextErrors.confirm = undefined;
      return nextErrors;
    });
  }

  const touch = (field: FieldKey) => () => setTouched((prev) => ({ ...prev, [field]: true }));

  function reset() {
    setCurrent('');
    setNext('');
    setConfirm('');
    setTouched({ current: false, next: false, confirm: false });
    setServerErrors({});
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched({ current: true, next: true, confirm: true });
    if (!canSave || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setServerErrors({});
    try {
      await passwordApi.changePassword({ currentPassword: current, newPassword: next, confirmPassword: confirm });
      reset();
      onSuccess();
    } catch (error) {
      const apiError = toPasswordApiError(error);
      switch (apiError.code) {
        case 'CURRENT_PASSWORD_INVALID':
          setServerErrors({ current: apiError.message });
          break;
        case 'PASSWORD_POLICY_VIOLATION':
          setServerErrors({ next: apiError.message });
          break;
        case 'PASSWORD_CONFIRMATION_MISMATCH':
          setServerErrors({ confirm: apiError.message });
          break;
        case 'SESSION_EXPIRED':
          setSessionExpired(true);
          setServerErrors({ form: apiError.message });
          break;
        default:
          setServerErrors({ form: apiError.message });
      }
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const currentError = serverErrors.current ?? (touched.current && !current ? 'Vui lòng nhập mật khẩu hiện tại.' : null);
  const showNextError = serverErrors.next ?? ((touched.next || next) && nextError ? nextError : null);
  const showConfirmError = serverErrors.confirm ?? ((touched.confirm || confirm) && confirmError ? confirmError : null);

  return (
    <form className="sec-panel" onSubmit={handleSubmit} noValidate aria-labelledby={`${idPrefix}-change-title`}>
      <h2 id={`${idPrefix}-change-title`} className="profile-editor-title">
        Đổi mật khẩu
      </h2>

      {passwordApiMode === 'fixture' && (
        <MockNotice>Chế độ mô phỏng: Backend chưa sẵn sàng, mật khẩu được kiểm tra bằng tài khoản demo.</MockNotice>
      )}

      <PasswordField
        id={`${idPrefix}-current`}
        label="Mật khẩu hiện tại"
        value={current}
        placeholder="Nhập mật khẩu hiện tại"
        autoComplete="current-password"
        error={currentError}
        disabled={submitting}
        onChange={(value) => update('current', value.slice(0, PASSWORD_MAX_LENGTH + 1))}
        onBlur={touch('current')}
        below={
          <div className="sec-forgot-row">
            <button type="button" className="sec-link" onClick={onForgotPassword} disabled={submitting}>
              Quên mật khẩu?
            </button>
          </div>
        }
      />

      <PasswordField
        id={`${idPrefix}-new`}
        label="Mật khẩu mới"
        value={next}
        placeholder="Nhập mật khẩu mới"
        autoComplete="new-password"
        error={showNextError}
        disabled={submitting}
        describedBy={`${idPrefix}-change-rules`}
        onChange={(value) => update('next', value.slice(0, PASSWORD_MAX_LENGTH + 1))}
        onBlur={touch('next')}
        below={<PasswordRules id={`${idPrefix}-change-rules`} value={next} />}
      />

      <PasswordField
        id={`${idPrefix}-confirm`}
        label="Xác nhận mật khẩu mới"
        value={confirm}
        placeholder="Nhập lại mật khẩu mới"
        autoComplete="new-password"
        error={showConfirmError}
        disabled={submitting}
        onChange={(value) => update('confirm', value.slice(0, PASSWORD_MAX_LENGTH + 1))}
        onBlur={touch('confirm')}
      />

      {serverErrors.form && (
        <FormAlert
          action={
            sessionExpired ? (
              <button type="button" className="sec-link" onClick={onSessionExpired}>
                Đăng nhập lại
              </button>
            ) : undefined
          }
        >
          {serverErrors.form}
        </FormAlert>
      )}

      <div className="pf-actions sec-actions">
        <button type="button" className="pf-btn pf-btn-ghost" onClick={reset} disabled={!hasInput || submitting}>
          Hủy
        </button>
        <button type="submit" className="pf-btn pf-btn-primary" disabled={!canSave} aria-busy={submitting}>
          {submitting && <LoaderCircle className="pf-spin" aria-hidden="true" />}
          {submitting ? 'Đang lưu…' : 'Lưu thay đổi'}
        </button>
      </div>
    </form>
  );
}
