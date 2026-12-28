import type { AuthenticatedAccount } from './login';

/**
 * Phiên đăng nhập của tab này: giữ access token, đổi token trước khi hết hạn và đồng bộ với các tab khác.
 *
 * Access token CHỈ nằm trong bộ nhớ của module. Refresh token nằm trong cookie HttpOnly, JavaScript không đọc được.
 * Trình duyệt chỉ lưu hai dấu không bí mật:
 * - localStorage `uth-chat:session`: trình duyệt này đang đăng nhập (kèm id người dùng) hay đã đăng xuất.
 * - sessionStorage `uth-chat:tab-user`: tab này đang là ai, để F5 không âm thầm thành người khác.
 */

const MARKER_KEY = 'uth-chat:session';
const TAB_USER_KEY = 'uth-chat:tab-user';
/** Tab demo, hoặc tab vừa bị thoát vì tài khoản đã đổi: không tự khôi phục cho tới lần đăng nhập sau. */
const TAB_BLOCKED = 'blocked';

const LOCK_NAME = 'uth-chat:session';
const REQUEST_TIMEOUT_MS = 15_000;
/** Đổi token sớm chừng này. Phải dài hơn 1 phút vì trình duyệt có thể làm chậm timer của tab nền. */
const REFRESH_LEAD_MS = 120_000;
/** Coi token là hết hạn sớm một chút để request không tới backend đúng lúc hết hạn. */
const EXPIRY_MARGIN_MS = 5_000;
const COOKIE_SETTLE_MS = 1_000;
const RETRY_BASE_MS = 5_000;
const RETRY_MAX_MS = 30_000;

export type SessionEndReason =
  | 'expired'
  | 'signed-out-elsewhere'
  | 'account-changed'
  | 'account-unavailable';

/** Phiên không còn dùng được, phải đăng nhập lại. */
export class SessionEndedError extends Error {
  readonly reason: SessionEndReason;

  constructor(reason: SessionEndReason) {
    super(reason);
    this.name = 'SessionEndedError';
    this.reason = reason;
  }
}

/** Chưa đổi được token vì mạng hoặc máy chủ. Phiên có thể vẫn còn, thử lại sau. */
export class SessionUnavailableError extends Error {
  constructor() {
    super('Session is temporarily unavailable');
    this.name = 'SessionUnavailableError';
  }
}

interface TokenGrant {
  token: string;
  expiresAt: number;
  refreshAt: number;
}

/** Mỗi lần đăng nhập hoặc khôi phục tạo một object mới. So sánh object để bỏ kết quả của phiên trước. */
export interface Session extends TokenGrant {
  readonly account: AuthenticatedAccount;
  refreshing: Promise<void> | null;
  failures: number;
}

let session: Session | null = null;
let restoring: Promise<AuthenticatedAccount> | null = null;
let refreshTimer: number | undefined;
const endListeners = new Set<(reason: SessionEndReason) => void>();
const renewListeners = new Set<() => void>();

/* ===== Dấu lưu ở trình duyệt ===== */

type Marker = { state: 'in'; userId: string; at: number } | { state: 'out'; at: number };

function readMarker(): Marker | null {
  try {
    const value = JSON.parse(localStorage.getItem(MARKER_KEY) ?? 'null') as Partial<Marker> | null;
    if (value?.state === 'out') return value as Marker;
    return value?.state === 'in' && typeof value.userId === 'string' ? (value as Marker) : null;
  } catch {
    return null;
  }
}

function writeMarker(marker: Marker | null) {
  try {
    if (marker) localStorage.setItem(MARKER_KEY, JSON.stringify(marker));
    else localStorage.removeItem(MARKER_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ: phiên vẫn dùng được, chỉ là F5 sẽ phải đăng nhập lại.
  }
}

function readTabUser(): string | null {
  try {
    return sessionStorage.getItem(TAB_USER_KEY);
  } catch {
    return null;
  }
}

function writeTabUser(value: string | null) {
  try {
    if (value) sessionStorage.setItem(TAB_USER_KEY, value);
    else sessionStorage.removeItem(TAB_USER_KEY);
  } catch {
    // Như writeMarker.
  }
}

/* ===== Gọi API ===== */

/** Không có Web Locks (trang mở bằng http://<IP LAN>) thì không thể đổi token an toàn giữa các tab. */
function canRefresh(): boolean {
  return 'locks' in navigator;
}

/**
 * Mọi request làm thay đổi cookie phiên (đăng nhập, đổi token, đăng xuất) phải chạy trong khóa này. Khóa chung cho
 * mọi tab, nên mỗi refresh token chỉ được gửi một lần và cookie cũ không ghi đè cookie của lần đăng nhập mới.
 */
export async function withSessionLock<T>(task: () => Promise<T>): Promise<T> {
  if (!canRefresh()) return task();
  return await navigator.locks.request(LOCK_NAME, task);
}

/** Đứt mạng hoặc hết giờ khi đang đọc thì ném lỗi như mất mạng, để không nhầm với một lỗi 401 không có mã. */
export async function readErrorCode(response: Response): Promise<string | null> {
  const text = await response.text();
  try {
    const body = JSON.parse(text) as { code?: unknown } | null;
    return typeof body?.code === 'string' ? body.code : null;
  } catch {
    return null;
  }
}

export function toGrant(body: unknown, requestedAt: number): TokenGrant {
  const { accessToken, expiresIn, sessionExpiresAt } = (body ?? {}) as Record<string, unknown>;
  if (typeof accessToken !== 'string' || !accessToken || typeof expiresIn !== 'number') {
    throw new SessionUnavailableError();
  }
  const lifetime = expiresIn * 1000;
  const expiresAt = requestedAt + lifetime;
  // Token hết hạn cùng lúc với cả phiên: đổi sớm cũng không được thêm giờ, chỉ gọi dồn dập ở cuối phiên.
  const lastToken =
    typeof sessionExpiresAt === 'string' && Date.parse(sessionExpiresAt) - expiresAt < 2_000;
  const lead = lastToken || !canRefresh() ? 0 : Math.min(REFRESH_LEAD_MS, lifetime / 2);
  return { token: accessToken, expiresAt, refreshAt: expiresAt - lead };
}

export function toAccount(body: unknown): AuthenticatedAccount {
  const { id, identifier, displayName, roles } = (body ?? {}) as Record<string, unknown>;
  if (typeof id !== 'string' || typeof identifier !== 'string' || !Array.isArray(roles)) {
    throw new SessionUnavailableError();
  }
  return {
    id,
    identifier,
    displayName: typeof displayName === 'string' ? displayName : undefined,
    roles: roles as string[],
    role: roles.includes('ADMIN') || roles.includes('SYSTEM_ADMIN') ? 'admin' : 'student',
  };
}

async function request(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(path, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new SessionUnavailableError();
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new SessionUnavailableError();
  }
}

/** Ném lỗi nếu tab khác đã đăng xuất hoặc đã đăng nhập tài khoản khác với `userId`. */
function assertMarker(userId: string | null) {
  const marker = readMarker();
  if (marker?.state === 'out') throw new SessionEndedError('signed-out-elsewhere');
  if (marker && userId && marker.userId !== userId) throw new SessionEndedError('account-changed');
}

/** Đổi refresh token trong cookie lấy access token mới, rồi hỏi backend token đó là của ai. */
async function renew(
  userId: string | null,
): Promise<{ grant: TokenGrant; account: AuthenticatedAccount }> {
  if (!canRefresh()) throw new SessionEndedError('expired');

  const grant = await withSessionLock(async () => {
    assertMarker(userId);
    const marker = readMarker();
    // keepalive: F5 giữa chừng thì trình duyệt vẫn nhận nốt cookie mới thay vì bỏ mất nó.
    const send = () =>
      request('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'X-Auth-Client': 'web' },
        keepalive: true,
      });
    let requestedAt = Date.now();
    let response = await send();
    if (response.status === 401) {
      // Trang vừa bị F5 có thể đã dùng token này và cookie mới đang về. Chờ một nhịp rồi thử đúng một lần nữa.
      await new Promise((resolve) => window.setTimeout(resolve, COOKIE_SETTLE_MS));
      requestedAt = Date.now();
      response = await send();
    }
    if (response.status === 401) {
      // Cookie chắc chắn hết dùng được: bỏ dấu để lần mở sau vào thẳng trang đăng nhập.
      if (readMarker()?.at === marker?.at) writeMarker(null);
      throw new SessionEndedError('expired');
    }
    if (!response.ok) throw new SessionUnavailableError();
    return toGrant(await readJson(response), requestedAt);
  });

  const response = await request('/api/v1/users/me', {
    headers: { Authorization: `Bearer ${grant.token}` },
  });
  if (response.status === 401) throw new SessionEndedError('expired');
  if (response.status === 403 && (await readErrorCode(response)) === 'SESSION_UNAVAILABLE') {
    throw new SessionEndedError('account-unavailable');
  }
  if (!response.ok) throw new SessionUnavailableError();
  const account = toAccount(await readJson(response));
  if (userId && account.id !== userId) throw new SessionEndedError('account-changed');
  // Trong lúc chờ, tab khác có thể đã đăng xuất hoặc đổi tài khoản.
  assertMarker(account.id ?? null);
  return { grant, account };
}

/* ===== Vòng đời phiên ===== */

function start(account: AuthenticatedAccount, grant: TokenGrant): AuthenticatedAccount {
  session = { account, ...grant, refreshing: null, failures: 0 };
  writeTabUser(account.id ?? null);
  schedule(session);
  return account;
}

/** Kết thúc phiên trong bộ nhớ của tab này. Không gọi API, không ảnh hưởng tab khác. */
export function endSession(owner: Session, reason: SessionEndReason) {
  if (session !== owner) return;
  session = null;
  window.clearTimeout(refreshTimer);
  writeTabUser(reason === 'account-changed' ? TAB_BLOCKED : null);
  endListeners.forEach((listener) => listener(reason));
}

function schedule(owner: Session) {
  window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(checkSession, Math.max(0, owner.refreshAt - Date.now()));
}

/** Kiểm lại ngay: tab khác có đổi gì không, token có tới lúc phải đổi không. */
function checkSession() {
  const owner = session;
  if (!owner) return;
  try {
    assertMarker(owner.account.id ?? null);
  } catch (error) {
    endSession(owner, (error as SessionEndedError).reason);
    return;
  }
  if (Date.now() >= owner.refreshAt) refresh(owner).catch(() => undefined);
  else schedule(owner);
}

function refresh(owner: Session): Promise<void> {
  owner.refreshing ??= runRefresh(owner).finally(() => {
    owner.refreshing = null;
  });
  return owner.refreshing;
}

async function runRefresh(owner: Session) {
  try {
    const { grant } = await renew(owner.account.id ?? null);
    if (session !== owner) return;
    // Giữ nguyên object account: đổi object sẽ làm khung chat dựng lại kết nối.
    Object.assign(owner, grant, { failures: 0 });
    schedule(owner);
    renewListeners.forEach((listener) => listener());
  } catch (error) {
    if (error instanceof SessionEndedError) {
      endSession(owner, error.reason);
    } else if (session === owner) {
      owner.refreshAt = Date.now() + Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** owner.failures);
      owner.failures += 1;
      schedule(owner);
    }
    throw error;
  }
}

window.addEventListener('storage', (event) => {
  if (event.key === MARKER_KEY) checkSession();
});
// Máy ngủ dậy, tab quay lại hoặc có mạng trở lại: timer có thể đã trễ.
window.addEventListener('focus', checkSession);
window.addEventListener('pageshow', checkSession);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkSession();
});
window.addEventListener('online', () => {
  if (session?.failures) session.refreshAt = Date.now();
  checkSession();
});

/* ===== Dùng ở trang đăng nhập ===== */

/** Gọi trong `withSessionLock`, ngay sau khi backend chấp nhận đăng nhập. */
export function openSession(account: AuthenticatedAccount, grant: TokenGrant): AuthenticatedAccount {
  writeMarker({ state: 'in', userId: account.id ?? '', at: Date.now() });
  return start(account, grant);
}

/** Tài khoản demo không có phiên ở backend. Chặn khôi phục để F5 không kéo tab này vào phiên thật còn cookie. */
export function openDemoSession() {
  writeTabUser(TAB_BLOCKED);
}

export function canRestoreSession(): boolean {
  if (session) return true;
  return canRefresh() && readMarker()?.state === 'in' && readTabUser() !== TAB_BLOCKED;
}

/** Dùng lại phiên trong bộ nhớ, hoặc đổi token để lấy lại phiên sau F5. Gọi nhiều lần vẫn chỉ chạy một lượt. */
export function restoreSession(): Promise<AuthenticatedAccount> {
  if (session) return Promise.resolve(session.account);
  restoring ??= renew(readTabUser())
    .then(({ grant, account }) => (session ? session.account : start(account, grant)))
    .catch((error: unknown) => {
      if (error instanceof SessionEndedError) {
        writeTabUser(error.reason === 'account-changed' ? TAB_BLOCKED : null);
      }
      throw error;
    })
    .finally(() => {
      restoring = null;
    });
  return restoring;
}

/** Báo khi phiên kết thúc ngoài ý muốn của người dùng ở tab này. `signOut` không báo. */
export function onSessionEnd(listener: (reason: SessionEndReason) => void): () => void {
  endListeners.add(listener);
  return () => void endListeners.delete(listener);
}

/**
 * W3-WEB-01: gọi `POST /api/v1/auth/logout` tại đây (header `X-Auth-Client: web`, không body, không Bearer).
 * Hàm này đã chạy trong khóa phiên: mọi lần đổi token trước đó đã xong, lần đăng nhập sau phải chờ. Nhớ đặt timeout.
 */
async function revokeServerSession(): Promise<void> {
  await request('/api/v1/auth/logout', {
    method: 'POST',
    headers: { 'X-Auth-Client': 'web' },
    credentials: 'same-origin',
    keepalive: true,
  });
}

/** Người dùng bấm Đăng xuất: thoát ngay ở mọi tab. Tài khoản demo không có phiên nên không ảnh hưởng tab khác. */
export function signOut() {
  if (!session) return;
  session = null;
  window.clearTimeout(refreshTimer);
  writeTabUser(null);
  writeMarker({ state: 'out', at: Date.now() });
  withSessionLock(revokeServerSession).catch(() => undefined);
}

/* ===== Dùng khi gọi API và WebSocket ===== */

export function getSession(): Session | null {
  return session;
}

/** Báo mỗi khi có access token mới. */
export function onSessionRenewed(listener: () => void): () => void {
  renewListeners.add(listener);
  return () => void renewListeners.delete(listener);
}

/** Lấy access token còn hạn. `rejected` là token vừa bị backend từ chối, phải thay bằng token khác. */
export async function getSessionToken(owner: Session, rejected?: string): Promise<string> {
  if (session !== owner) throw new SessionEndedError('expired');
  if (owner.token === rejected || Date.now() >= owner.expiresAt - EXPIRY_MARGIN_MS) {
    await refresh(owner);
    if (session !== owner) throw new SessionEndedError('expired');
  }
  return owner.token;
}

/**
 * `fetch` kèm access token. Backend báo token hết hạn thì đổi token và gọi lại đúng một lần; phiên bị thu hồi thì
 * kết thúc phiên và ném `SessionEndedError`. Phản hồi về sau khi đã đổi phiên bị bỏ.
 *
 * `timeoutMs` chỉ tính từ lúc gửi request, không tính thời gian chờ đổi token, và tính lại cho lần gọi thứ hai.
 */
export async function authorizedFetch(
  path: string,
  {
    timeoutMs,
    signal,
    ...init
  }: Omit<RequestInit, 'headers' | 'signal'> & {
    headers?: Record<string, string>;
    signal: AbortSignal;
    timeoutMs: number;
  },
): Promise<Response> {
  const owner = session;
  if (!owner) throw new SessionEndedError('expired');

  let rejected: string | undefined;
  for (;;) {
    const token = await getSessionToken(owner, rejected);
    const response = await fetch(path, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${token}` },
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });
    const code = response.status === 401 ? await readErrorCode(response) : null;
    if (session !== owner) throw new SessionEndedError('expired');
    if (response.status !== 401) return response;
    if (rejected !== undefined || !isRenewable(code)) {
      endSession(owner, 'expired');
      throw new SessionEndedError('expired');
    }
    rejected = token;
  }
}

/** Mã lỗi cho biết chỉ access token hỏng, phiên có thể vẫn còn. */
export function isRenewable(code: string | null | undefined): boolean {
  return code === 'ACCESS_TOKEN_EXPIRED' || code === 'AUTH_TOKEN_INVALID';
}
