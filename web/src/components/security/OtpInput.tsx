import { forwardRef, useImperativeHandle, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';

export interface OtpInputHandle {
  focus: (index?: number) => void;
}

interface OtpInputProps {
  idPrefix: string;
  length: number;
  value: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  onChange: (value: string) => void;
  /** Gọi khi người dùng nhấn Enter lúc đã nhập đủ mã. */
  onComplete?: () => void;
}

const onlyDigits = (text: string) => text.replace(/\D/g, '');

/** Các ô nhập OTP, chỉ chấp nhận chữ số; hỗ trợ tự chuyển ô, Backspace, phím mũi tên và dán cả mã. */
export const OtpInput = forwardRef<OtpInputHandle, OtpInputProps>(function OtpInput(
  { idPrefix, length, value, disabled, invalid, describedBy, onChange, onComplete },
  ref,
) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, index) => value[index] ?? '');

  useImperativeHandle(ref, () => ({
    focus: (index = 0) => inputs.current[Math.min(index, length - 1)]?.focus(),
  }));

  function focusAt(index: number) {
    const target = inputs.current[Math.max(0, Math.min(index, length - 1))];
    target?.focus();
    target?.select();
  }

  /** Ghi `text` bắt đầu từ ô `start`, trả về chuỗi mới. */
  function fillFrom(start: number, text: string) {
    const next = [...digits];
    // Không để ô trống ở giữa: luôn ghi tiếp từ ô trống đầu tiên nếu người dùng nhảy cóc.
    let cursor = Math.min(start, value.length);
    for (const char of text) {
      if (cursor >= length) break;
      next[cursor] = char;
      cursor += 1;
    }
    onChange(next.join('').slice(0, length));
    focusAt(Math.min(cursor, length - 1));
  }

  function handleChange(index: number, raw: string) {
    const clean = onlyDigits(raw);
    if (!clean) return;
    // Autofill "one-time-code" hoặc gõ nhanh có thể đưa nhiều ký tự vào một ô.
    fillFrom(index, clean.length > 1 ? clean : clean.slice(-1));
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const next = [...digits];
      if (next[index]) {
        next[index] = '';
        onChange(next.join(''));
        return;
      }
      if (index > 0) {
        next[index - 1] = '';
        onChange(next.join(''));
        focusAt(index - 1);
      }
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusAt(index - 1);
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusAt(index + 1);
      return;
    }
    if (event.key === 'Enter') {
      if (value.length === length) onComplete?.();
      return;
    }
    // Chặn ký tự ngoài định dạng ngay từ phím bấm (vẫn cho phép phím tắt và điều hướng).
    if (event.key.length === 1 && !/\d/.test(event.key) && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
    }
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const pasted = onlyDigits(event.clipboardData.getData('text'));
    if (!pasted) return;
    // Dán cả mã thì điền từ ô đầu; dán một phần thì điền từ ô hiện tại.
    fillFrom(pasted.length >= length ? 0 : index, pasted);
  }

  return (
    <div className="sec-otp" role="group" aria-label="Mã xác minh" aria-describedby={describedBy}>
      {digits.map((digit, index) => (
        <input
          key={index}
          id={index === 0 ? idPrefix : `${idPrefix}-${index}`}
          ref={(node) => {
            inputs.current[index] = node;
          }}
          className="sec-otp-cell"
          value={digit}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={index === 0 ? length : 1}
          disabled={disabled}
          aria-invalid={invalid}
          aria-label={`Chữ số ${index + 1} trên ${length}`}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          onFocus={(event) => event.target.select()}
        />
      ))}
    </div>
  );
});
