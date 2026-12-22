/**
 * Đổi mật khẩu và khôi phục mật khẩu (FR-AUTH-05).
 *
 * Bám theo `docs/contracts/openapi.yaml` v0.4:
 * - `POST /api/v1/auth/change-password`  (Access JWT, 204, thu hồi MỌI phiên kể cả phiên gọi)
 * - `POST /api/v1/auth/forgot-password`  (202 đồng nhất, không xác nhận đã gửi mail)
 * - `POST /api/v1/auth/verify-otp`       (OTP 6 chữ số, TTL 300 giây → Reset Token 300 giây)
 * - `POST /api/v1/auth/reset-password`   (Bearer Reset Token, 204, thu hồi mọi phiên)
 *
 * Trạng thái tích hợp: cả bốn endpoint đều `x-implementation-status: NOT IMPLEMENTED`.
 * - Bản build DEV dùng fixture trong bộ nhớ (`passwordApiMode === 'fixture'`) để kiểm thử giao diện.
 *   Fixture KHÔNG đổi mật khẩu thật và UI luôn ghi rõ là mô phỏng.
 * - Bản build production gọi HTTP theo contract; khi chưa có Backend, người dùng sẽ thấy lỗi kết nối thật.
 *
 * Bảo mật: không ghi mật khẩu, OTP hay Reset Token vào log/localStorage. Reset Token chỉ giữ trong
 * bộ nhớ của luồng khôi phục và bị bỏ khi luồng kết thúc.
 */
import { loginStudent } from './login';

/* ===== Chính sách ===== */

/**
 * Giới hạn đã có trong hệ thống: tối thiểu 8 ký tự (form cũ trong SettingsModal) và tối đa 256 ký tự
 * (`ChangePasswordRequest`/`ResetPasswordRequest`). Contract ghi "chính sách mật khẩu mới đã duyệt" nhưng
 * chưa công bố chi tiết — [UNKNOWN - NEED VERIFICATION]. Backend luôn là nơi quyết định cuối (422).
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 256;
/** `VerifyOtpRequest.otp`: `^[0-9]{6}$`. */
export const OTP_LENGTH = 6;
/** README contract/SRS v1.10: gửi lại tối thiểu sau 60 giây. Chỉ dùng để khóa nút, Backend vẫn tự kiểm. */
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
/** README contract/SRS v1.10: OTP có hiệu lực 300 giây. Chỉ để hiển thị hướng dẫn. */
export const OTP_TTL_SECONDS = 300;

export interface PasswordRule {
  id: 'length';
  label: string;
  test: (value: string) => boolean;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'length',
    label: `Từ ${PASSWORD_MIN_LENGTH} đến ${PASSWORD_MAX_LENGTH} ký tự`,
    test: (value) => value.length >= PASSWORD_MIN_LENGTH && value.length <= PASSWORD_MAX_LENGTH,
  },
];

export function validateNewPassword(value: string): string | null {
  if (!value) return 'Vui lòng nhập mật khẩu mới.';
  if (value.length < PASSWORD_MIN_LENGTH) return `Mật khẩu mới cần tối thiểu ${PASSWORD_MIN_LENGTH} ký tự.`;
  if (value.length > PASSWORD_MAX_LENGTH) return `Mật khẩu mới tối đa ${PASSWORD_MAX_LENGTH} ký tự.`;
  return null;
}

export function validateConfirmPassword(newPassword: string, confirm: string): string | null {
  if (!confirm) return 'Vui lòng nhập lại mật khẩu mới.';
  return confirm === newPassword ? null : 'Mật khẩu xác nhận không khớp.';
}

/** Che phần đầu email, ví dụ `sv.uth@ut.edu.vn` → `sv.***@ut.edu.vn`. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return '***';
  const local = email.slice(0, at);
  const keep = Math.min(3, Math.max(1, Math.floor(local.length / 2)));
  return `${local.slice(0, keep)}***${email.slice(at)}`;
}

/** Chuẩn hóa theo mô tả `ForgotPasswordRequest.email`: trim và hạ chữ thường phần domain. */
function normalizeEduEmail(email: string): string {
  const clean = email.trim();
  const at = clean.lastIndexOf('@');
  return at < 0 ? clean : clean.slice(0, at) + clean.slice(at).toLowerCase();
}

/* ===== Lỗi ===== */

export type PasswordErrorCode =
  | 'CURRENT_PASSWORD_INVALID'
  | 'PASSWORD_POLICY_VIOLATION'
  | 'PASSWORD_CONFIRMATION_MISMATCH'
  | 'RECOVERY_OTP_INVALID'
  | 'RESET_TOKEN_INVALID'
  | 'SESSION_EXPIRED'
  | 'RATE_LIMITED'
  | 'UNAVAILABLE'
  | 'INVALID_REQUEST'
  | 'NETWORK'
  | 'UNKNOWN';

export class PasswordApiError extends Error {
  readonly code: PasswordErrorCode;
  /** Giây chờ từ header `Retry-After` khi bị 429. */
  readonly retryAfterSeconds?: number;

  constructor(code: PasswordErrorCode, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'PasswordApiError';
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const MESSAGES: Record<PasswordErrorCode, string> = {
  CURRENT_PASSWORD_INVALID: 'Mật khẩu hiện tại không đúng.',
  PASSWORD_POLICY_VIOLATION: 'Mật khẩu mới chưa đáp ứng chính sách bảo mật.',
  PASSWORD_CONFIRMATION_MISMATCH: 'Mật khẩu xác nhận không khớp.',
  RECOVERY_OTP_INVALID: 'Mã xác minh không đúng hoặc đã hết hạn.',
  RESET_TOKEN_INVALID: 'Phiên đặt lại mật khẩu đã hết hạn. Vui lòng xác minh lại email.',
  SESSION_EXPIRED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  RATE_LIMITED: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
  UNAVAILABLE: 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.',
  INVALID_REQUEST: 'Dữ liệu gửi lên không hợp lệ.',
  NETWORK: 'Không thể kết nối máy chủ. Kiểm tra mạng và thử lại.',
  UNKNOWN: 'Đã có lỗi xảy ra. Vui lòng thử lại.',
};

function apiError(code: PasswordErrorCode, retryAfterSeconds?: number) {
  const base = MESSAGES[code];
  const message =
    code === 'RATE_LIMITED' && retryAfterSeconds
      ? `Bạn thao tác quá nhanh. Vui lòng thử lại sau ${retryAfterSeconds} giây.`
      : base;
  return new PasswordApiError(code, message, retryAfterSeconds);
}

export function toPasswordApiError(error: unknown): PasswordApiError {
  return error instanceof PasswordApiError ? error : apiError('UNKNOWN');
}

/* ===== API ===== */

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface ResetPasswordInput {
  newPassword: string;
  confirmPassword: string;
}

export interface ResetGrant {
  /** Opaque, chỉ giữ trong bộ nhớ của luồng khôi phục. */
  resetToken: string;
  expiresAt: number;
}

export interface PasswordSecurityApi {
  changePassword(input: ChangePasswordInput): Promise<void>;
  /** Chỉ là "đã tiếp nhận" (202), không xác nhận thư đã tới. */
  requestRecoveryOtp(email: string): Promise<void>;
  verifyRecoveryOtp(email: string, otp: string): Promise<ResetGrant>;
  resetPassword(resetToken: string, input: ResetPasswordInput): Promise<void>;
}

/* ----- HTTP theo contract ----- */

/** Nguồn Access JWT; module đăng nhập thật sẽ gắn vào khi tích hợp Backend. */
let accessTokenProvider: () => string | null = () => null;

export function setAccessTokenProvider(provider: () => string | null) {
  accessTokenProvider = provider;
}

const KNOWN_CODES = new Set<PasswordErrorCode>([
  'CURRENT_PASSWORD_INVALID',
  'PASSWORD_POLICY_VIOLATION',
  'PASSWORD_CONFIRMATION_MISMATCH',
  'RECOVERY_OTP_INVALID',
  'RESET_TOKEN_INVALID',
  'RATE_LIMITED',
  'INVALID_REQUEST',
]);

async function readErrorCode(response: Response): Promise<string | undefined> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object' && typeof (body as { code?: unknown }).code === 'string') {
      return (body as { code: string }).code;
    }
  } catch {
    // Body rỗng hoặc không phải JSON.
  }
  return undefined;
}

async function postJson(path: string, body: unknown, bearer?: string | null): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Auth-Client': 'web',
  };
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    throw apiError('NETWORK');
  }
  if (response.ok) return response;

  const code = await readErrorCode(response);
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('Retry-After'));
    throw apiError('RATE_LIMITED', Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined);
  }
  if (response.status === 503) throw apiError('UNAVAILABLE');
  if (code && KNOWN_CODES.has(code as PasswordErrorCode)) throw apiError(code as PasswordErrorCode);
  if (response.status === 401) throw apiError('SESSION_EXPIRED');
  if (response.status === 400) throw apiError('INVALID_REQUEST');
  throw apiError('UNKNOWN');
}

const httpApi: PasswordSecurityApi = {
  async changePassword(input) {
    await postJson('/api/v1/auth/change-password', input, accessTokenProvider());
  },
  async requestRecoveryOtp(email) {
    await postJson('/api/v1/auth/forgot-password', { email: normalizeEduEmail(email) });
  },
  async verifyRecoveryOtp(email, otp) {
    const response = await postJson('/api/v1/auth/verify-otp', { email: normalizeEduEmail(email), otp });
    const body = (await response.json().catch(() => null)) as { resetToken?: unknown; expiresIn?: unknown } | null;
    if (!body || typeof body.resetToken !== 'string' || typeof body.expiresIn !== 'number') {
      throw apiError('UNKNOWN');
    }
    return { resetToken: body.resetToken, expiresAt: Date.now() + body.expiresIn * 1000 };
  },
  async resetPassword(resetToken, input) {
    // Reset 401 luôn là RESET_TOKEN_INVALID theo contract, không phải hết phiên đăng nhập.
    try {
      await postJson('/api/v1/auth/reset-password', input, resetToken);
    } catch (error) {
      if (error instanceof PasswordApiError && error.code === 'SESSION_EXPIRED') throw apiError('RESET_TOKEN_INVALID');
      throw error;
    }
  },
};

/* ----- Fixture (chỉ bản DEV) ----- */

/** Hiển thị mã mô phỏng cho người kiểm thử UI. Chỉ được gọi khi đang ở chế độ fixture. */
export type FixtureOtpListener = (otp: string | null) => void;
let fixtureOtpListener: FixtureOtpListener | null = null;

export function onFixtureOtp(listener: FixtureOtpListener | null) {
  fixtureOtpListener = listener;
}

const FIXTURE_LATENCY_MS = 700;
const FIXTURE_MAX_FAILED_ATTEMPTS = 5;

interface FixtureChallenge {
  email: string;
  otp: string;
  expiresAt: number;
  lastSentAt: number;
  failedAttempts: number;
}

const fixtureChallenges = new Map<string, FixtureChallenge>();
const fixtureResetTokens = new Map<string, { email: string; expiresAt: number }>();

function randomDigits(length: number) {
  const values = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(values, (value) => String(value % 10)).join('');
}

function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function fixtureRoundTrip() {
  await new Promise<void>((resolve) => window.setTimeout(resolve, FIXTURE_LATENCY_MS));
  // Bật "Offline" trong DevTools để kiểm thử nhánh lỗi mạng.
  if (!navigator.onLine) throw apiError('NETWORK');
}

function fixtureCheckNewPassword(input: ResetPasswordInput) {
  if (validateNewPassword(input.newPassword)) throw apiError('PASSWORD_POLICY_VIOLATION');
  if (input.newPassword !== input.confirmPassword) throw apiError('PASSWORD_CONFIRMATION_MISMATCH');
}

/** Tài khoản đang đăng nhập trong mock; fixture cần để kiểm mật khẩu hiện tại qua mock đăng nhập. */
let fixtureIdentifier: string | null = null;

export function setFixtureAccount(identifier: string | null) {
  fixtureIdentifier = identifier;
}

const fixtureApi: PasswordSecurityApi = {
  async changePassword(input) {
    await fixtureRoundTrip();
    // Không giữ mật khẩu riêng: kiểm bằng chính mock đăng nhập hiện có.
    const result = fixtureIdentifier
      ? await loginStudent({ identifier: fixtureIdentifier, password: input.currentPassword, rememberMe: false })
      : { ok: false as const };
    if (!result.ok) throw apiError('CURRENT_PASSWORD_INVALID');
    fixtureCheckNewPassword(input);
  },
  async requestRecoveryOtp(email) {
    await fixtureRoundTrip();
    const key = normalizeEduEmail(email);
    const now = Date.now();
    const existing = fixtureChallenges.get(key);
    // 202 đồng nhất: trong cooldown thì không cấp mã mới nhưng vẫn trả "đã tiếp nhận".
    if (existing && now - existing.lastSentAt < OTP_RESEND_COOLDOWN_SECONDS * 1000) return;
    const otp = randomDigits(OTP_LENGTH);
    fixtureChallenges.set(key, {
      email: key,
      otp,
      expiresAt: now + OTP_TTL_SECONDS * 1000,
      lastSentAt: now,
      // Gửi lại không reset ngân sách thử sai (README contract, REC-12).
      failedAttempts: existing?.failedAttempts ?? 0,
    });
    fixtureOtpListener?.(otp);
  },
  async verifyRecoveryOtp(email, otp) {
    await fixtureRoundTrip();
    const key = normalizeEduEmail(email);
    const challenge = fixtureChallenges.get(key);
    const valid =
      challenge
      && challenge.failedAttempts < FIXTURE_MAX_FAILED_ATTEMPTS
      && Date.now() < challenge.expiresAt
      && challenge.otp === otp;
    if (!valid) {
      if (challenge) challenge.failedAttempts += 1;
      throw apiError('RECOVERY_OTP_INVALID');
    }
    fixtureChallenges.delete(key);
    fixtureOtpListener?.(null);
    const resetToken = randomToken();
    const expiresAt = Date.now() + OTP_TTL_SECONDS * 1000;
    fixtureResetTokens.set(resetToken, { email: key, expiresAt });
    return { resetToken, expiresAt };
  },
  async resetPassword(resetToken, input) {
    await fixtureRoundTrip();
    const grant = fixtureResetTokens.get(resetToken);
    if (!grant || Date.now() >= grant.expiresAt) {
      fixtureResetTokens.delete(resetToken);
      throw apiError('RESET_TOKEN_INVALID');
    }
    // 422 không tiêu thụ token (REC-17).
    fixtureCheckNewPassword(input);
    fixtureResetTokens.delete(resetToken);
  },
};

export const passwordApiMode: 'fixture' | 'http' = import.meta.env.DEV ? 'fixture' : 'http';
export const passwordApi: PasswordSecurityApi = passwordApiMode === 'fixture' ? fixtureApi : httpApi;
