export const roleNames = {
  STUDENT: 'Sinh viên', LECTURER: 'Giảng viên', STAFF: 'Nhân viên',
  ADMIN: 'Quản trị viên', SYSTEM_ADMIN: 'Quản trị hệ thống',
} as const;
export type Role = keyof typeof roleNames;
export type AccountState = 'active' | 'locked' | 'disabled';
export const accountStates = { active: 'Hoạt động', locked: 'Bị khóa', disabled: 'Vô hiệu hóa' };
export interface AdminAccount {
  id: string; name: string; email: string; role: Role; status: AccountState; issuedAt: string;
}
export interface AuditEvent {
  id: string; at: string; actor: string; action: string; target: string; success: boolean;
  before?: string; after?: string;
}
export interface MaintenanceEntry {
  id: string; start: string; end?: string; actor: string; reason: string;
}
export type BackupKind = 'Database' | 'Tệp';
export type BackupState = 'complete' | 'pending' | 'failed';
export const backupStates = { complete: 'Hoàn tất', pending: 'Đang xử lý', failed: 'Thất bại' };
export interface Backup {
  id: string; kind: BackupKind; at: string; mb: number; status: BackupState; simulated?: boolean;
}
export const testEnvironment = 'Môi trường thử nghiệm';
export interface RestoreEntry {
  id: string; backupId: string; kind: BackupKind; at: string; environment: string;
  result: 'passed' | 'failed' | 'simulated'; note: string;
}
export interface AdminRecords {
  accounts: AdminAccount[];
  directory: Omit<AdminAccount, 'status' | 'issuedAt'>[];
  audit: AuditEvent[];
  maintenance: { enabled: boolean; reason: string; message: string; history: MaintenanceEntry[] };
  backups: Backup[];
  restores: RestoreEntry[];
}

const date = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
});
const clock = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false,
});
export const formatDate = (value: string) => date.format(new Date(value));
export const formatTime = (value: string) => clock.format(new Date(value));
export const formatDateTime = (value: string) => formatDate(value) + ' · ' + formatTime(value);
export const formatNumber = (value: number) => value.toLocaleString('vi-VN', { useGrouping: true });
export const formatSize = (mb: number) => mb >= 1000
  ? (mb / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' GB'
  : formatNumber(mb) + ' MB';

export function inDateRange(value: string, start: string, end: string) {
  const timestamp = Date.parse(value);
  return (!start || timestamp >= Date.parse(start + 'T00:00:00+07:00'))
    && (!end || timestamp <= Date.parse(end + 'T23:59:59.999+07:00'));
}

export function searchable(text: string) {
  return text.toLocaleLowerCase('vi-VN').normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('đ', 'd');
}

export function countAccounts(accounts: AdminAccount[]) {
  return accounts.reduce((counts, account) => {
    counts[account.status]++;
    return counts;
  }, { active: 0, locked: 0, disabled: 0 });
}

export function paginate<T>(items: T[], requestedPage: number, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(requestedPage, pages);
  const start = (page - 1) * size;
  return { page, pages, start, rows: items.slice(start, start + size) };
}
