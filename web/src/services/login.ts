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

interface LoginApiResponse {
  accessToken: string;
  user: {
    id: string;
    identifier: string;
    displayName: string;
    roles: string[];
  };
}

let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function clearAccessToken(): void {
  accessToken = null;
}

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
  const result = await authenticateDemo(credentials, demo);

  if (!result.ok) {
    throw new Error('Không thể đăng nhập lúc này');
  }

  return result;
}

async function authenticateApi(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  // Không để token của phiên trước còn sót khi chuyển sang tài khoản khác hoặc tài khoản demo.
  clearAccessToken();
  try {
    const response = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Auth-Client': 'web',
      },
      body: JSON.stringify(credentials),
    });

    if (response.status === 401) {
      return {
        ok: false,
        reason: 'UNAUTHORIZED',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        reason: 'SERVER_ERROR',
      };
    }

    const data = (await response.json()) as LoginApiResponse;

    accessToken = data.accessToken;

    return {
      ok: true,
      account: {
        id: data.user.id,
        identifier: data.user.identifier,
        displayName: data.user.displayName,
        roles: data.user.roles,
        role:
          data.user.roles.includes('ADMIN') ||
          data.user.roles.includes('SYSTEM_ADMIN')
            ? 'admin'
            : 'student',
      },
    };
  } catch {
    throw new Error('Không thể đăng nhập lúc này');
  }
}

export async function loginStudent(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  const result = await authenticateApi(credentials);

  if (result.ok) {
    return result;
  }

  if (result.reason === 'UNAUTHORIZED') {
    return result;
  }

  return loginWithDemo(credentials, demoStudent);
}

export async function loginAdmin(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  const result = await authenticateApi(credentials);

  if (result.ok) {
    return result;
  }

  if (result.reason === 'UNAUTHORIZED') {
    return result;
  }

  return loginWithDemo(credentials, demoAdmin);
}
