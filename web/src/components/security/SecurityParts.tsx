import { useEffect, useState, type ReactNode } from 'react';
import { Check, CircleAlert, CircleCheck, Circle, LogIn } from 'lucide-react';
import { PASSWORD_RULES } from '@/services/passwordSecurity';

/** Điều kiện mật khẩu theo chính sách hiện có, đánh dấu đạt/chưa đạt theo giá trị đang nhập. */
export function PasswordRules({ id, value }: { id: string; value: string }) {
  return (
    <ul id={id} className="sec-rules" aria-label="Điều kiện mật khẩu">
      {PASSWORD_RULES.map((rule) => {
        const passed = rule.test(value);
        return (
          <li key={rule.id} className={passed ? 'is-passed' : undefined}>
            {passed ? <CircleCheck aria-hidden="true" /> : <Circle aria-hidden="true" />}
            <span>{rule.label}</span>
            <span className="sr-only">{passed ? '(đã đạt)' : '(chưa đạt)'}</span>
          </li>
        );
      })}
    </ul>
  );
}

const STEPS = ['Xác minh email', 'Nhập mã OTP', 'Đặt lại mật khẩu'] as const;

/** Thanh tiến trình ba bước; chỉ hiển thị, không cho bấm để nhảy bước. */
export function RecoveryStepper({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="sec-stepper" aria-label="Tiến trình khôi phục mật khẩu">
      {STEPS.map((label, index) => {
        const step = index + 1;
        const state = step < current ? 'done' : step === current ? 'current' : 'todo';
        return (
          <li key={label} className={`sec-step is-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="sec-step-dot" aria-hidden="true">
              {state === 'done' ? <Check /> : step}
            </span>
            <span className="sec-step-label">
              {label}
              <span className="sr-only">
                {state === 'done' ? ' (đã hoàn thành)' : state === 'current' ? ' (bước hiện tại)' : ' (chưa thực hiện)'}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function FormAlert({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="sec-alert" role="alert">
      <CircleAlert aria-hidden="true" />
      <div>
        <p>{children}</p>
        {action}
      </div>
    </div>
  );
}

/** Nhãn cảnh báo dữ liệu mô phỏng (chế độ fixture). */
export function MockNotice({ children }: { children: ReactNode }) {
  return <p className="sec-mock">{children}</p>;
}

const AUTO_RELOGIN_SECONDS = 10;

interface PasswordSuccessProps {
  kind: 'change' | 'reset';
  mock: boolean;
  onRelogin: () => void;
}

/**
 * Hoàn tất đổi/đặt lại mật khẩu. Theo contract (PasswordUpdated 204), Backend thu hồi MỌI phiên kể cả phiên
 * hiện tại và không cấp phiên mới, nên giao diện không giữ phiên cũ: tự chuyển về đăng nhập sau vài giây.
 */
export function PasswordSuccess({ kind, mock, onRelogin }: PasswordSuccessProps) {
  const [secondsLeft, setSecondsLeft] = useState(AUTO_RELOGIN_SECONDS);

  useEffect(() => {
    if (secondsLeft <= 0) {
      onRelogin();
      return;
    }
    const timer = window.setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft, onRelogin]);

  return (
    <div className="sec-success" role="status" aria-live="polite">
      <span className="sec-success-icon" aria-hidden="true">
        <CircleCheck />
      </span>
      <h2>{kind === 'change' ? 'Đổi mật khẩu thành công' : 'Đặt lại mật khẩu thành công'}</h2>
      <p>
        Mật khẩu của bạn đã được cập nhật. Vì lý do bảo mật, tất cả phiên đăng nhập trên mọi thiết bị đã được đăng
        xuất. Vui lòng đăng nhập lại bằng mật khẩu mới.
      </p>
      {mock && (
        <MockNotice>
          Chế độ mô phỏng: Backend chưa sẵn sàng nên mật khẩu thật chưa thay đổi và chưa có phiên nào bị thu hồi trên
          máy chủ.
        </MockNotice>
      )}
      <button type="button" className="pf-btn pf-btn-primary" onClick={onRelogin}>
        <LogIn aria-hidden="true" />
        Đăng nhập lại
      </button>
      <p className="sec-success-countdown">Tự động chuyển đến trang đăng nhập sau {secondsLeft} giây.</p>
    </div>
  );
}
