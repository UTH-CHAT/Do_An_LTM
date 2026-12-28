import { openDemoSession, openSession, toAccount, toGrant, withSessionLock } from './session';

export type AccountRole = 'student' | 'admin';

interface LoginCredentials {
  identifier: string;
  password: string;
  rememberMe: boolean;
}

export interface AuthenticatedAccount {
  /** Id người dùng do backend cấp. Tài khoản demo không có trường này. */
  id?: string;
  role: AccountRole;
  roles?: readonly string[];
  identifier: string;
  displayName?: string;
}

export function canAccessAdmin(account: AuthenticatedAccount): boolean {
  return (
    account.roles?.some(
      (role) => role === 'ADMIN' || role === 'SYSTEM_ADMIN',
    ) ?? false
  );
}

type LoginResult =
  | { ok: true; account: AuthenticatedAccount }
  | { ok: false; reason?: 'UNAUTHORIZED' | 'SERVER_ERROR' };

/** Đăng nhập giữ khóa phiên nên phải có hạn, nếu không các tab khác không đổi được token. */
const LOGIN_TIMEOUT_MS = 30_000;

interface DemoAccount {
  account: AuthenticatedAccount;
  password: string;
}

const demoStudent: DemoAccount = {
  account: {
    role: 'student',
    identifier: 'demo123',
    displayName: 'Sinh viên demo',
  },
  password: 'demo123',
};

const demoAdmin: DemoAccount = {
  account: {
    role: 'admin',
    roles: ['SYSTEM_ADMIN'],
    identifier: 'admin',
    displayName: 'Quản trị viên demo',
  },
  password: 'admin123',
};

async function authenticateDemo(
  credentials: LoginCredentials,
  demo: DemoAccount,
): Promise<LoginResult> {
  await new Promise<void>((resolve) =>
    window.setTimeout(resolve, 650),
  );

  const matches =
    credentials.identifier === demo.account.identifier &&
    credentials.password === demo.password;

  return matches
    ? { ok: true, account: demo.account }
    : { ok: false, reason: 'UNAUTHORIZED' };
}

async function loginWithDemo(
  credentials: LoginCredentials,
  demo: DemoAccount,
): Promise<LoginResult> {
  if (!import.meta.env.DEV) {
    throw new Error('Không thể đăng nhập lúc này');
  }

  const result = await authenticateDemo(credentials, demo);

  if (!result.ok) {
    throw new Error('Không thể đăng nhập lúc này');
  }

  openDemoSession();
  return result;
}

function postLogin(
  credentials: LoginCredentials,
  cookies: RequestCredentials,
): Promise<Response> {
  return fetch('/api/v1/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Auth-Client': 'web',
    },
    body: JSON.stringify(credentials),
    credentials: cookies,
    signal: AbortSignal.timeout(LOGIN_TIMEOUT_MS),
  });
}

async function openApiSession(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  const requestedAt = Date.now();
  const response = await postLogin(credentials, 'same-origin');

  if (response.status === 401) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }

  if (!response.ok) {
    return { ok: false, reason: 'SERVER_ERROR' };
  }

  const data = (await response.json()) as { user?: unknown };
  return { ok: true, account: openSession(toAccount(data.user), toGrant(data, requestedAt)) };
}

async function authenticateApi(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  try {
    return await withSessionLock(() => openApiSession(credentials));
  } catch {
    throw new Error('Không thể đăng nhập lúc này');
  }
}

/**
 * Chỉ kiểm mật khẩu, không đụng phiên đang dùng: `omit` để trình duyệt không lưu cookie trong phản hồi.
 * Backend vẫn tạo một phiên thừa, nên chỉ dùng cho fixture đổi mật khẩu ở bản DEV.
 */
export async function checkPassword(identifier: string, password: string): Promise<boolean> {
  const credentials = { identifier, password, rememberMe: false };
  const response = await postLogin(credentials, 'omit');
  if (response.ok || response.status === 401) return response.ok;
  if (!import.meta.env.DEV) return false;
  return (await authenticateDemo(credentials, demoStudent)).ok;
}

async function loginWithFallback(
  credentials: LoginCredentials,
  demo: DemoAccount,
): Promise<LoginResult> {
  const result = await authenticateApi(credentials);

  if (result.ok || result.reason === 'UNAUTHORIZED') {
    return result;
  }

  if (!import.meta.env.DEV) {
    throw new Error('Không thể đăng nhập lúc này');
  }

  return loginWithDemo(credentials, demo);
}

export async function loginStudent(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  return loginWithFallback(credentials, demoStudent);
}

export async function loginAdmin(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  return loginWithFallback(credentials, demoAdmin);
}
