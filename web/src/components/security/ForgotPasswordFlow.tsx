import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, CircleCheck, LoaderCircle, Lock, Mail } from 'lucide-react';
import {
  OTP_LENGTH,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
  PASSWORD_MAX_LENGTH,
  maskEmail,
  onFixtureOtp,
  passwordApi,
  passwordApiMode,
  toPasswordApiError,
  validateConfirmPassword,
  validateNewPassword,
  type ResetGrant,
} from '@/services/passwordSecurity';
import { OtpInput, type OtpInputHandle } from './OtpInput';
import { PasswordField } from './PasswordField';
import { FormAlert, MockNotice, PasswordRules, RecoveryStepper } from './SecurityParts';

interface ForgotPasswordFlowProps {
  idPrefix: string;
  /** Email trường đã liên kết, lấy từ phiên đăng nhập. Người dùng không nhập/sửa được. */
  email: string;
  onExit: () => void;
  onSuccess: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

type Step = 1 | 2 | 3;

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

function formatSeconds(total: number) {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Quên mật khẩu trong phiên đăng nhập: forgot-password → verify-otp → reset-password.
 * Bước chỉ tiến khi Backend xác nhận; bước 3 chỉ hiện khi đang giữ Reset Token trong bộ nhớ.
 */
export function ForgotPasswordFlow({ idPrefix, email, onExit, onSuccess, onDirtyChange }: ForgotPasswordFlowProps) {
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Bước 2
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [resendNotice, setResendNotice] = useState(false);
  const [fixtureOtp, setFixtureOtp] = useState<string | null>(null);
  const otpRef = useRef<OtpInputHandle>(null);

  // Bước 3 — Reset Token chỉ nằm trong state của component này.
  const [grant, setGrant] = useState<ResetGrant | null>(null);
  const [grantExpired, setGrantExpired] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState({ next: false, confirm: false });
  const [fieldErrors, setFieldErrors] = useState<{ next?: string; confirm?: string }>({});

  const masked = maskEmail(email);
  const now = useNow(resendAt !== null || grant !== null);
  const resendSeconds = resendAt ? Math.max(0, Math.ceil((resendAt - now) / 1000)) : 0;
  const tokenExpired = grantExpired || (grant !== null && now >= grant.expiresAt);
  // Không cho vào bước 3 nếu chưa có Reset Token do Backend cấp.
  const visibleStep: Step = step === 3 && !grant ? 1 : step;

  useEffect(() => {
    onDirtyChange(visibleStep > 1);
  }, [visibleStep, onDirtyChange]);

  // Chế độ fixture: hiển thị mã mô phỏng cho người kiểm thử thay vì gửi email.
  useEffect(() => {
    if (passwordApiMode !== 'fixture') return;
    onFixtureOtp(setFixtureOtp);
    return () => onFixtureOtp(null);
  }, []);

  useEffect(() => {
    if (visibleStep === 2) otpRef.current?.focus(0);
  }, [visibleStep]);

  const run = useCallback(async (task: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFormError(null);
    try {
      await task();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);

  function clearRecoveryData() {
    setOtp('');
    setOtpError(null);
    setGrant(null);
    setGrantExpired(false);
    setNewPassword('');
    setConfirm('');
    setTouched({ next: false, confirm: false });
    setFieldErrors({});
    setFixtureOtp(null);
  }

  function cancel() {
    clearRecoveryData();
    onExit();
  }

  /* ----- Bước 1 ----- */
  function sendCode() {
    void run(async () => {
      try {
        await passwordApi.requestRecoveryOtp(email);
        setResendAt(Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);
        setResendNotice(false);
        setOtp('');
        setOtpError(null);
        setStep(2);
      } catch (error) {
        setFormError(toPasswordApiError(error).message);
      }
    });
  }

  /* ----- Bước 2 ----- */
  function resendCode() {
    if (resendSeconds > 0) return;
    void run(async () => {
      try {
        await passwordApi.requestRecoveryOtp(email);
        setResendAt(Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);
        setResendNotice(true);
        setOtp('');
        setOtpError(null);
        otpRef.current?.focus(0);
      } catch (error) {
        setFormError(toPasswordApiError(error).message);
      }
    });
  }

  function verifyCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (otp.length !== OTP_LENGTH) return;
    void run(async () => {
      try {
        const nextGrant = await passwordApi.verifyRecoveryOtp(email, otp);
        setOtp('');
        setGrant(nextGrant);
        setGrantExpired(false);
        setResendAt(null);
        setStep(3);
      } catch (error) {
        const apiError = toPasswordApiError(error);
        if (apiError.code === 'RECOVERY_OTP_INVALID') {
          setOtpError(apiError.message);
          setOtp('');
          otpRef.current?.focus(0);
        } else {
          setFormError(apiError.message);
        }
      }
    });
  }

  /* ----- Bước 3 ----- */
  const nextError = validateNewPassword(newPassword);
  const confirmError = validateConfirmPassword(newPassword, confirm);
  const canReset = !nextError && !confirmError && !busy && !tokenExpired;

  function restartVerification() {
    clearRecoveryData();
    setFormError(null);
    setResendAt(null);
    setStep(1);
  }

  function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched({ next: true, confirm: true });
    if (!grant || !canReset) return;
    const token = grant.resetToken;
    void run(async () => {
      try {
        await passwordApi.resetPassword(token, { newPassword, confirmPassword: confirm });
        clearRecoveryData();
        setResendAt(null);
        onSuccess();
      } catch (error) {
        const apiError = toPasswordApiError(error);
        if (apiError.code === 'RESET_TOKEN_INVALID') {
          setGrantExpired(true);
        } else if (apiError.code === 'PASSWORD_POLICY_VIOLATION') {
          setFieldErrors({ next: apiError.message });
        } else if (apiError.code === 'PASSWORD_CONFIRMATION_MISMATCH') {
          setFieldErrors({ confirm: apiError.message });
        } else {
          setFormError(apiError.message);
        }
      }
    });
  }

  const showNextError = fieldErrors.next ?? ((touched.next || newPassword) && nextError ? nextError : null);
  const showConfirmError = fieldErrors.confirm ?? ((touched.confirm || confirm) && confirmError ? confirmError : null);
  const titleId = `${idPrefix}-recovery-title`;

  return (
    <div className="sec-panel sec-recovery">
      {visibleStep === 1 && (
        <button type="button" className="sec-back-link" onClick={cancel} disabled={busy}>
          <ArrowLeft aria-hidden="true" />
          Quay lại đổi mật khẩu
        </button>
      )}
      {visibleStep === 2 && (
        <button
          type="button"
          className="sec-back-link"
          onClick={() => {
            setOtp('');
            setOtpError(null);
            setFormError(null);
            setStep(1);
          }}
          disabled={busy}
        >
          <ArrowLeft aria-hidden="true" />
          Quay lại xác minh email
        </button>
      )}

      <div className="sec-recovery-head">
        <h2 id={titleId} className="profile-editor-title">
          {visibleStep === 1 ? 'Quên mật khẩu' : visibleStep === 2 ? 'Nhập mã OTP' : 'Đặt lại mật khẩu'}
        </h2>
        <p className="sec-desc">
          {visibleStep === 1
            ? 'Xác minh email trường để đặt lại mật khẩu của bạn.'
            : visibleStep === 2
              ? 'Nhập mã xác minh đã gửi đến email trường của bạn.'
              : 'Tạo mật khẩu mới cho tài khoản của bạn.'}
        </p>
      </div>

      <RecoveryStepper current={visibleStep} />

      {visibleStep === 1 && (
        <form
          className="sec-step-body"
          aria-labelledby={titleId}
          onSubmit={(event) => {
            event.preventDefault();
            if (resendSeconds > 0) {
              setStep(2);
              return;
            }
            sendCode();
          }}
        >
          <div className="pf-field">
            <label htmlFor={`${idPrefix}-email`}>Email trường</label>
            <div className="pf-input-wrap sec-pwd has-lead">
              <Mail className="sec-pwd-lead" aria-hidden="true" />
              <input
                id={`${idPrefix}-email`}
                className="pf-input"
                value={masked}
                readOnly
                aria-readonly="true"
                aria-describedby={`${idPrefix}-email-hint`}
              />
              <Lock className="pf-input-lock" aria-hidden="true" />
            </div>
            <p id={`${idPrefix}-email-hint`} className="pf-hint">
              Mã xác minh sẽ được gửi đến email đã liên kết với tài khoản của bạn.
            </p>
          </div>

          {formError && <FormAlert>{formError}</FormAlert>}

          <div className="pf-actions sec-actions">
            <button type="button" className="pf-btn pf-btn-ghost" onClick={cancel} disabled={busy}>
              Hủy
            </button>
            <button type="submit" className="pf-btn pf-btn-primary" disabled={busy} aria-busy={busy}>
              {busy && <LoaderCircle className="pf-spin" aria-hidden="true" />}
              {busy ? 'Đang gửi…' : resendSeconds > 0 ? 'Nhập mã đã gửi' : 'Gửi mã xác minh'}
            </button>
          </div>
        </form>
      )}

      {visibleStep === 2 && (
        <form className="sec-step-body" aria-labelledby={titleId} onSubmit={verifyCode}>
          {passwordApiMode === 'fixture' && (
            <MockNotice>
              Chế độ mô phỏng: chưa gửi email thật.{' '}
              {fixtureOtp ? (
                <>
                  Mã kiểm thử: <strong className="tabular-nums">{fixtureOtp}</strong>
                </>
              ) : (
                'Mã kiểm thử trước đó vẫn còn hiệu lực.'
              )}
            </MockNotice>
          )}

          <OtpInput
            ref={otpRef}
            idPrefix={`${idPrefix}-otp`}
            length={OTP_LENGTH}
            value={otp}
            disabled={busy}
            invalid={Boolean(otpError)}
            describedBy={`${idPrefix}-otp-info${otpError ? ` ${idPrefix}-otp-error` : ''}`}
            onChange={(value) => {
              setOtp(value);
              if (otpError) setOtpError(null);
            }}
            onComplete={() => verifyCode()}
          />
          {otpError && (
            <p id={`${idPrefix}-otp-error`} className="pf-hint is-error sec-center">
              {otpError}
            </p>
          )}

          <div id={`${idPrefix}-otp-info`} className="sec-otp-info">
            <p>
              Mã đã được gửi đến <strong>{masked}</strong> nếu tài khoản đủ điều kiện. Mã có hiệu lực trong{' '}
              {Math.round(OTP_TTL_SECONDS / 60)} phút.
            </p>
            <p aria-live="polite">
              Chưa nhận được mã?{' '}
              {resendSeconds > 0 ? (
                <span className="sec-muted">
                  Gửi lại mã sau <span className="tabular-nums">{formatSeconds(resendSeconds)}</span>
                </span>
              ) : (
                <button type="button" className="sec-link" onClick={resendCode} disabled={busy}>
                  Gửi lại mã
                </button>
              )}
            </p>
            {resendNotice && resendSeconds > 0 && <p className="sec-muted">Đã gửi yêu cầu cấp mã mới.</p>}
            <p className="sec-muted">Kiểm tra cả thư mục Spam. Nếu không truy cập được email trường, hãy liên hệ Quản trị viên.</p>
          </div>

          {formError && <FormAlert>{formError}</FormAlert>}

          <div className="pf-actions sec-actions">
            <button type="button" className="pf-btn pf-btn-ghost" onClick={cancel} disabled={busy}>
              Hủy
            </button>
            <button
              type="submit"
              className="pf-btn pf-btn-primary"
              disabled={busy || otp.length !== OTP_LENGTH}
              aria-busy={busy}
            >
              {busy && <LoaderCircle className="pf-spin" aria-hidden="true" />}
              {busy ? 'Đang xác minh…' : 'Xác minh'}
            </button>
          </div>
        </form>
      )}

      {visibleStep === 3 && (
        <form className="sec-step-body" aria-labelledby={titleId} onSubmit={resetPassword} noValidate>
          <p className="sec-verified">
            <CircleCheck aria-hidden="true" />
            Đã xác minh email trường
          </p>

          {tokenExpired && (
            <FormAlert
              action={
                <button type="button" className="sec-link" onClick={restartVerification}>
                  Xác minh lại email
                </button>
              }
            >
              Phiên đặt lại mật khẩu đã hết hạn. Vui lòng xác minh lại email để nhận mã mới.
            </FormAlert>
          )}

          <PasswordField
            id={`${idPrefix}-reset-new`}
            label="Mật khẩu mới"
            value={newPassword}
            placeholder="Nhập mật khẩu mới"
            autoComplete="new-password"
            leadingLock
            error={showNextError}
            disabled={busy || tokenExpired}
            describedBy={`${idPrefix}-reset-rules`}
            onChange={(value) => {
              setNewPassword(value.slice(0, PASSWORD_MAX_LENGTH + 1));
              setFieldErrors({});
              setFormError(null);
            }}
            onBlur={() => setTouched((prev) => ({ ...prev, next: true }))}
            below={<PasswordRules id={`${idPrefix}-reset-rules`} value={newPassword} />}
          />

          <PasswordField
            id={`${idPrefix}-reset-confirm`}
            label="Xác nhận mật khẩu mới"
            value={confirm}
            placeholder="Nhập lại mật khẩu mới"
            autoComplete="new-password"
            leadingLock
            error={showConfirmError}
            disabled={busy || tokenExpired}
            onChange={(value) => {
              setConfirm(value.slice(0, PASSWORD_MAX_LENGTH + 1));
              setFieldErrors((prev) => ({ ...prev, confirm: undefined }));
              setFormError(null);
            }}
            onBlur={() => setTouched((prev) => ({ ...prev, confirm: true }))}
          />

          {formError && <FormAlert>{formError}</FormAlert>}

          <div className="pf-actions sec-actions">
            <button type="button" className="pf-btn pf-btn-ghost" onClick={cancel} disabled={busy}>
              Hủy
            </button>
            <button type="submit" className="pf-btn pf-btn-primary" disabled={!canReset} aria-busy={busy}>
              {busy && <LoaderCircle className="pf-spin" aria-hidden="true" />}
              {busy ? 'Đang đặt lại…' : 'Đặt lại mật khẩu'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
