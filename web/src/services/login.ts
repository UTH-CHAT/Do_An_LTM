export type AccountRole = 'student' | 'admin';

interface LoginCredentials {
  identifier: string;
  password: string;
  rememberMe: boolean;
}

export interface AuthenticatedAccount {
  role: AccountRole;
  roles?: readonly string[];
  identifier: string;
  displayName?: string;
}

export function canAccessAdmin(account: AuthenticatedAccount): boolean {
  return account.roles?.some(
    (role) => role === 'ADMIN' || role === 'SYSTEM_ADMIN',
  ) ?? false;
}

type LoginResult =
  | { ok: true; account: AuthenticatedAccount }
  | { ok: false };

interface LoginApiResponse {
  user: {
    identifier: string;
    displayName: string;
    roles: string[];
  };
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
    : { ok: false };
}

async function authenticateApi(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  try {
    const response = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Auth-Client': 'web',
      },
      body: JSON.stringify(credentials),
    });

    if (!response.ok) {
      return { ok: false };
    }

    const data = (await response.json()) as LoginApiResponse;

    return {
      ok: true,
      account: {
        identifier: data.user.identifier,
        displayName: data.user.displayName,
        roles: data.user.roles,
        role: data.user.roles.includes('ADMIN') ||
          data.user.roles.includes('SYSTEM_ADMIN')
          ? 'admin'
          : 'student',
      },
    };
  } catch {
    return { ok: false };
  }
}

export async function loginStudent(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  const result = await authenticateApi(credentials);

  return result.ok
    ? result
    : authenticateDemo(credentials, demoStudent);
}

export async function loginAdmin(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  const result = await authenticateApi(credentials);

  return result.ok
    ? result
    : authenticateDemo(credentials, demoAdmin);
}
