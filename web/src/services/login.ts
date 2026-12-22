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
  return account.roles?.some(role => role === 'ADMIN' || role === 'SYSTEM_ADMIN') ?? false;
}

type LoginResult =
  | { ok: true; account: AuthenticatedAccount }
  | { ok: false };

interface DemoAccount {
  account: AuthenticatedAccount;
  password: string;
}

const demoStudent: DemoAccount = {
  account: { role: 'student', identifier: 'demo123' },
  password: 'demo123',
};

const demoAdmin: DemoAccount = {
  account: { role: 'admin', roles: ['SYSTEM_ADMIN'], identifier: 'admin', displayName: 'Quản trị viên' },
  password: 'admin123',
};

async function authenticateDemo(credentials: LoginCredentials, demo: DemoAccount): Promise<LoginResult> {
  await new Promise<void>((resolve) => window.setTimeout(resolve, 650));

  const matches = credentials.identifier === demo.account.identifier && credentials.password === demo.password;
  return matches ? { ok: true, account: demo.account } : { ok: false };
}

export function loginStudent(credentials: LoginCredentials): Promise<LoginResult> {
  // TODO: Use the agreed student HTTPS API and session policy for rememberMe.
  return authenticateDemo(credentials, demoStudent);
}

export function loginAdmin(credentials: LoginCredentials): Promise<LoginResult> {
  // TODO: Use the administrator HTTPS API, with MFA and role checks enforced by the server.
  return authenticateDemo(credentials, demoAdmin);
}
