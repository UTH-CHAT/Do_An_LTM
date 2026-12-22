import type { AuthenticatedAccount } from './login';

/**
 * Hồ sơ của người dùng đang đăng nhập.
 *
 * Trạng thái tích hợp:
 * - `id`, `studentCode` (identifier) và `fullName` (displayName ↔ full_name) khớp với
 *   `GET /api/v1/users/me` trong `docs/contracts/openapi.yaml` v0.4. Endpoint này vẫn NOT IMPLEMENTED,
 *   nên hiện chỉ lấy từ tài khoản đăng nhập mock.
 * - `email`, `department`, `displayName` (tên hiển thị), `bio` và `avatarUrl` CHƯA có trong contract.
 *   Mọi thao tác cập nhật bên dưới là MÔ PHỎNG: lưu trên trình duyệt, không gọi Backend.
 */
export interface AccountProfile {
  id: string;
  /** MSSV / tên đăng nhập do nhà trường cấp. Không cho người dùng sửa. */
  studentCode: string;
  /** Họ và tên do nhà trường quản lý. Không cho người dùng sửa. */
  fullName: string;
  /** Email trường. Không cho người dùng sửa. */
  email: string;
  department: string;
  /** Tên hiển thị trong ứng dụng; rỗng nghĩa là dùng họ và tên. */
  displayName: string;
  bio: string;
  avatarUrl: string | null;
}

export interface ProfileChanges {
  displayName: string;
  bio: string;
}

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 50;
export const BIO_MAX = 200;

/** [PROPOSED] SRS/contract chưa quy định giới hạn ảnh đại diện; dùng 5 MB cho tới khi Backend chốt. */
export const AVATAR_MAX_SIZE_MB = 5;
export const AVATAR_MAX_SIZE_BYTES = AVATAR_MAX_SIZE_MB * 1024 * 1024;
export const AVATAR_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
const AVATAR_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const AVATAR_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

const STORAGE_PREFIX = 'uth-chat-profile-mock-v1:';
const MOCK_LATENCY_MS = 700;

/** Dữ liệu mẫu cho tài khoản demo, thay cho phản hồi `GET /users/me` khi chưa có Backend. */
const PROFILE_FIXTURES: Record<string, Pick<AccountProfile, 'fullName' | 'email' | 'department'>> = {
  demo123: {
    fullName: 'Nguyễn Văn A',
    email: 'sv.uth@ut.edu.vn',
    department: 'Khoa Công nghệ thông tin',
  },
};

/** Tên dùng trên toàn ứng dụng: tên hiển thị nếu có, ngược lại là họ và tên. */
export function getPublicName(profile: AccountProfile): string {
  return profile.displayName.trim() || profile.fullName;
}

export function validateDisplayName(value: string): string | null {
  const clean = value.trim();
  if (clean.length < DISPLAY_NAME_MIN) {
    return `Tên hiển thị cần ít nhất ${DISPLAY_NAME_MIN} ký tự.`;
  }
  if (clean.length > DISPLAY_NAME_MAX) {
    return `Tên hiển thị tối đa ${DISPLAY_NAME_MAX} ký tự.`;
  }
  if (/[<>]/.test(clean)) return 'Tên hiển thị không được chứa ký tự < hoặc >.';
  return null;
}

export function validateBio(value: string): string | null {
  return value.trim().length > BIO_MAX ? `Giới thiệu tối đa ${BIO_MAX} ký tự.` : null;
}

export function validateAvatarFile(file: File): string | null {
  // Một số trình duyệt để trống MIME; khi đó kiểm tra theo phần mở rộng.
  const mimeOk = file.type ? AVATAR_MIME_TYPES.has(file.type) : true;
  if (!mimeOk || !AVATAR_EXTENSIONS.test(file.name)) {
    return 'Chỉ hỗ trợ ảnh JPG, JPEG, PNG hoặc WEBP.';
  }
  if (file.size > AVATAR_MAX_SIZE_BYTES) {
    return `Ảnh vượt quá dung lượng tối đa ${AVATAR_MAX_SIZE_MB} MB.`;
  }
  if (file.size === 0) return 'Tệp ảnh rỗng, vui lòng chọn ảnh khác.';
  return null;
}

function readStoredChanges(studentCode: string): Partial<ProfileChanges> {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + studentCode);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const { displayName, bio } = parsed as Record<string, unknown>;
    return {
      displayName: typeof displayName === 'string' ? displayName : undefined,
      bio: typeof bio === 'string' ? bio : undefined,
    };
  } catch {
    return {};
  }
}

/** Dựng hồ sơ từ tài khoản đang đăng nhập (mock thay cho `GET /api/v1/users/me`). */
export function getCurrentProfile(account: AuthenticatedAccount): AccountProfile {
  const studentCode = account.identifier;
  const fixture = PROFILE_FIXTURES[studentCode];
  const stored = readStoredChanges(studentCode);
  return {
    id: studentCode,
    studentCode,
    fullName: account.displayName?.trim() || fixture?.fullName || studentCode,
    // [UNKNOWN - NEED VERIFICATION] Contract chưa trả email; tạm suy ra theo miền email trường.
    email: fixture?.email ?? `${studentCode}@ut.edu.vn`,
    department: fixture?.department ?? '',
    displayName: stored.displayName ?? '',
    bio: stored.bio ?? '',
    avatarUrl: null,
  };
}

function delay(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

/** MÔ PHỎNG: chưa có endpoint cập nhật hồ sơ trong contract. Chỉ lưu tên hiển thị và giới thiệu. */
export async function updateProfileMock(studentCode: string, changes: ProfileChanges): Promise<ProfileChanges> {
  await delay(MOCK_LATENCY_MS);
  const clean: ProfileChanges = {
    displayName: changes.displayName.trim(),
    bio: changes.bio.trim(),
  };
  try {
    localStorage.setItem(STORAGE_PREFIX + studentCode, JSON.stringify(clean));
  } catch {
    throw new Error('Không thể lưu thay đổi trên trình duyệt này.');
  }
  return clean;
}

/** MÔ PHỎNG: chưa có endpoint tải ảnh đại diện. Trả về data URL, chỉ tồn tại trong phiên hiện tại. */
export async function uploadAvatarMock(file: File): Promise<string> {
  const error = validateAvatarFile(file);
  if (error) throw new Error(error);
  const [dataUrl] = await Promise.all([
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Không đọc được ảnh.'));
      reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
      reader.readAsDataURL(file);
    }),
    delay(MOCK_LATENCY_MS),
  ]);
  return dataUrl;
}
