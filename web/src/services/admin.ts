import { mockServices, mockSessions, type AdminDate, type AdminOverview, type AdminPeriod } from '@/data/adminMock';
import { initialAdminRecords, monitoringFixture } from '@/data/adminOperationsMock';
import {
  accountStates, countAccounts, formatDateTime, roleNames, testEnvironment,
  type AccountState, type AdminAccount, type AdminRecords, type AuditEvent, type BackupKind, type Role,
} from '@/data/adminTypes';
import { canAccessAdmin, type AuthenticatedAccount } from './login';

export type AdminOperation =
  | { kind: 'issue'; id: string }
  | { kind: 'role'; id: string; role: Role }
  | { kind: 'state'; id: string; state: AccountState }
  | { kind: 'reset'; id: string }
  | { kind: 'maintenance'; enabled: boolean; message: string; reason: string }
  | { kind: 'backup'; dataKind: BackupKind }
  | { kind: 'restore'; id: string; environment: string };

let records = initialAdminRecords;
let monitoringCheckedAt = monitoringFixture.checkedAt;

export function isSystemAdmin(account: AuthenticatedAccount) {
  return account.roles?.includes('SYSTEM_ADMIN') === true;
}

export function canManageAccount(actor: AuthenticatedAccount, target: AdminAccount) {
  return canAccessAdmin(actor) && actor.identifier.toLowerCase() !== target.id.toLowerCase()
    && (isSystemAdmin(actor) || (target.role !== 'ADMIN' && target.role !== 'SYSTEM_ADMIN'));
}

function requireAdmin(account: AuthenticatedAccount, systemOnly = false) {
  if (!canAccessAdmin(account) || (systemOnly && !isSystemAdmin(account))) {
    throw new Error(systemOnly ? 'Thao tác yêu cầu vai trò SYSTEM_ADMIN.' : 'Phiên hiện tại không có quyền quản trị.');
  }
}

export async function loadAdminRecords(account: AuthenticatedAccount): Promise<AdminRecords> {
  requireAdmin(account);
  return records;
}

export async function loadMonitoring(account: AuthenticatedAccount, refresh = false) {
  requireAdmin(account);
  if (refresh) monitoringCheckedAt = new Date().toISOString();
  return {
    ...monitoringFixture,
    checkedAt: monitoringCheckedAt,
    services: mockServices.map((service, index) => ({
      ...service,
      serving: index === 0,
      response: monitoringFixture.response[index],
      checkedAt: new Date(Date.parse(monitoringCheckedAt) - [2000, 2000, 1000, 1000, 3000][index]).toISOString(),
    })),
  };
}

export async function performAdminOperation(actor: AuthenticatedAccount, operation: AdminOperation): Promise<string> {
  requireAdmin(actor);
  const at = new Date().toISOString();
  const id = crypto.randomUUID();
  const actorName = actor.displayName || actor.identifier;
  const audit = (action: string, target: string, before?: string, after?: string) => {
    const event: AuditEvent = { id: 'EVT-' + id.slice(0, 8).toUpperCase(), at, actor: actorName, action, target, success: true, before, after };
    records = { ...records, audit: [event, ...records.audit] };
    return 'Đã ghi nhận thao tác mô phỏng. Dữ liệu thật không thay đổi.';
  };

  switch (operation.kind) {
    case 'issue': {
      const candidate = records.directory.find(person => person.id === operation.id);
      if (!candidate || records.accounts.some(person => person.id === candidate.id)) throw new Error('Tài khoản UTH này không còn khả dụng để cấp.');
      records = { ...records, accounts: [{ ...candidate, status: 'active', issuedAt: at }, ...records.accounts] };
      return audit('Cấp tài khoản', candidate.id, undefined, roleNames[candidate.role]);
    }
    case 'role':
    case 'state':
    case 'reset': {
      const target = records.accounts.find(person => person.id === operation.id);
      if (!target || !canManageAccount(actor, target)) throw new Error('Bạn không có quyền thao tác trên tài khoản này.');
      if (target.status === 'disabled') throw new Error('Tài khoản đã bị vô hiệu hóa.');
      if (operation.kind === 'reset') return audit('Khôi phục mật khẩu', target.id);
      if (operation.kind === 'role') {
        if (operation.role === 'ADMIN' || operation.role === 'SYSTEM_ADMIN') requireAdmin(actor, true);
        if (target.role === operation.role) throw new Error('Hãy chọn một vai trò khác.');
        records = { ...records, accounts: records.accounts.map(person => person === target ? { ...person, role: operation.role } : person) };
        return audit('Đổi vai trò', target.id, roleNames[target.role], roleNames[operation.role]);
      }
      if (operation.state === target.status) throw new Error('Trạng thái tài khoản đã thay đổi. Hãy làm mới dữ liệu.');
      records = { ...records, accounts: records.accounts.map(person => person === target ? { ...person, status: operation.state } : person) };
      const action = { active: 'Mở khóa tài khoản', locked: 'Khóa tài khoản', disabled: 'Vô hiệu hóa tài khoản' }[operation.state];
      return audit(action, target.id, accountStates[target.status], accountStates[operation.state]);
    }
    case 'maintenance': {
      requireAdmin(actor, true);
      const message = operation.message.trim();
      const reason = operation.reason.trim();
      if (!message || message.length > 400 || !reason || reason.length > 150) throw new Error('Nhập thông báo (tối đa 400 ký tự) và lý do (tối đa 150 ký tự).');
      if (records.maintenance.enabled === operation.enabled) throw new Error('Trạng thái bảo trì đã thay đổi. Hãy làm mới dữ liệu.');
      const history = operation.enabled
        ? [{ id, start: at, actor: actorName, reason }, ...records.maintenance.history]
        : records.maintenance.history.map(entry => entry.end ? entry : { ...entry, end: at });
      records = { ...records, maintenance: { enabled: operation.enabled, message, reason, history } };
      return audit(operation.enabled ? 'Bật bảo trì' : 'Tắt bảo trì', 'Hệ thống', operation.enabled ? 'Đang tắt' : 'Đang bật', operation.enabled ? 'Đang bật' : 'Đang tắt');
    }
    case 'backup': {
      requireAdmin(actor, true);
      const backup = { id: 'BK-DEMO-' + id.slice(0, 8).toUpperCase(), kind: operation.dataKind, at,
        status: 'complete' as const, mb: operation.dataKind === 'Database' ? 682 : 1120, simulated: true };
      records = { ...records, backups: [backup, ...records.backups] };
      return audit('Tạo bản sao lưu', backup.id);
    }
    case 'restore': {
      requireAdmin(actor, true);
      const backup = records.backups.find(item => item.id === operation.id && item.status === 'complete');
      if (!backup || operation.environment !== testEnvironment) throw new Error('Chọn bản sao lưu khả dụng và môi trường thử nghiệm.');
      records = { ...records, restores: [{ id, backupId: backup.id, kind: backup.kind, at,
        environment: operation.environment, result: 'simulated', note: 'Đã xác nhận quy trình demo. Không có dữ liệu được phục hồi.' }, ...records.restores] };
      return audit('Xác nhận mô phỏng phục hồi', backup.id);
    }
  }
}

// Both the overview and management pages read the same demo records.
export async function loadAdminOverview(date: AdminDate, period: AdminPeriod): Promise<AdminOverview | null> {
  const counts = countAccounts(records.accounts);
  const backup = records.backups.find(item => item.status === 'complete');
  return {
    counts: { total: records.accounts.length, active: counts.active, locked: counts.locked, connections: monitoringFixture.connections.at(-1) ?? 0 },
    sessions: mockSessions(date, period),
    services: mockServices,
    logs: records.audit.slice(0, 3).map(event => ({
      action: event.action + ' · ' + event.target, actor: event.actor, time: formatDateTime(event.at), success: event.success,
    })),
    maintenance: records.maintenance.enabled,
    backup: backup ? formatDateTime(backup.at) : null,
  };
}
