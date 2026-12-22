import { testEnvironment, type AdminAccount, type AdminRecords, type AuditEvent, type Role } from './adminTypes';

const issuedAt = '2025-09-01T09:00:00+07:00';
const people: [string, string, string, Role, AdminAccount['status']][] = [
  ['SV000001', 'Nguyễn An', 'sv001', 'STUDENT', 'active'],
  ['SV000002', 'Trần Minh', 'sv002', 'STUDENT', 'active'],
  ['GV000001', 'Lê Hà Thư', 'gv001', 'LECTURER', 'active'],
  ['NV000001', 'Phạm Quang Duy', 'nv001', 'STAFF', 'locked'],
  ['AD000001', 'Đỗ Mai Linh', 'ad001', 'ADMIN', 'active'],
  ['SYS000001', 'Vũ Hoàng', 'sys001', 'SYSTEM_ADMIN', 'disabled'],
  ['SV000003', 'Trần Tuấn Long', 'sv003', 'STUDENT', 'active'],
];
const actor = 'Quản trị viên';
const stamp = (day: number, time: string) => `2026-12-${String(day).padStart(2, '0')}T${time}:00+07:00`;
const sampleEvents: Omit<AuditEvent, 'actor' | 'id'>[] = [
  { at: stamp(21, '14:28'), action: 'Bật bảo trì', target: 'Hệ thống', success: true, before: 'Đang tắt', after: 'Đang bật' },
  { at: stamp(21, '11:20'), action: 'Khóa tài khoản', target: 'Tài khoản (NV000001)', success: true, before: 'Hoạt động', after: 'Bị khóa' },
  { at: stamp(20, '16:45'), action: 'Mở khóa tài khoản', target: 'Tài khoản (SV000001)', success: true, before: 'Bị khóa', after: 'Hoạt động' },
  { at: stamp(20, '11:10'), action: 'Đổi vai trò', target: 'Tài khoản (GV000001)', success: true, before: 'Nhân viên', after: 'Giảng viên' },
  { at: stamp(19, '15:32'), action: 'Khôi phục mật khẩu', target: 'Tài khoản (SV000002)', success: true },
  { at: stamp(19, '09:18'), action: 'Tắt bảo trì', target: 'Hệ thống', success: true, before: 'Đang bật', after: 'Đang tắt' },
  { at: stamp(18, '17:05'), action: 'Tạo bản sao lưu', target: 'Database', success: true },
  { at: stamp(18, '10:07'), action: 'Khóa tài khoản', target: 'Tài khoản (SV000003)', success: false },
];

export const roleDescriptions = {
  STUDENT: ['Truy cập chức năng người dùng theo quyền tài khoản UTH.'],
  LECTURER: ['Truy cập chức năng người dùng theo quyền tài khoản UTH.'],
  STAFF: ['Truy cập chức năng người dùng theo quyền tài khoản UTH.'],
  ADMIN: ['Quản lý tài khoản, tra cứu nhật ký và xem tình trạng hệ thống.'],
  SYSTEM_ADMIN: ['Quyền quản trị và điều khiển chế độ bảo trì theo SRS.', 'Trong bản demo, quản lý tài khoản quản trị và mô phỏng sao lưu, phục hồi.'],
};

export const initialAdminRecords: AdminRecords = {
  accounts: [
    ...people.map(([id, name, email, role, status]) => ({ id, name, email: email + '@example.edu', role, status, issuedAt })),
    ...Array.from({ length: 1241 }, (_, index): AdminAccount => {
      const ordinal = String(index + 4).padStart(6, '0');
      return { id: 'SV' + ordinal, name: 'Sinh viên mẫu ' + ordinal, email: 'sv' + ordinal + '@example.edu',
        role: 'STUDENT', status: index < 11 ? 'locked' : index < 50 ? 'disabled' : 'active', issuedAt };
    }),
  ],
  directory: [
    { id: 'SV009001', name: 'Nguyễn Khánh Vy', email: 'sv009001@example.edu', role: 'STUDENT' },
    { id: 'GV009001', name: 'Trần Hoàng Nam', email: 'gv009001@example.edu', role: 'LECTURER' },
    { id: 'NV009001', name: 'Lê Minh Anh', email: 'nv009001@example.edu', role: 'STAFF' },
  ],
  audit: [
    ...sampleEvents.map((event, index) => ({ ...event, id: 'EVT-' + String(219 - index).padStart(5, '0'), actor })),
    { id: 'EVT-00220', at: stamp(21, '14:40'), actor, action: 'Tắt bảo trì', target: 'Hệ thống', success: true, before: 'Đang bật', after: 'Đang tắt' },
    ...Array.from({ length: 33 }, (_, index): AuditEvent => ({
      id: 'EVT-' + String(180 - index).padStart(5, '0'), at: stamp(21, '08:' + String(index).padStart(2, '0')),
      actor, action: 'Đổi vai trò', target: 'Tài khoản mẫu', success: index >= 2,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
  maintenance: {
    enabled: false, message: 'UTH CHAT đang bảo trì. Vui lòng thử lại sau.', reason: 'Cập nhật hệ thống',
    history: [
      { id: 'MT-3', start: stamp(21, '14:28'), end: stamp(21, '14:40'), actor, reason: 'Cập nhật hệ thống' },
      { id: 'MT-2', start: stamp(20, '15:30'), end: stamp(20, '16:10'), actor, reason: 'Nâng cấp phiên bản' },
      { id: 'MT-1', start: stamp(12, '09:00'), end: stamp(12, '09:45'), actor, reason: 'Tối ưu hiệu năng' },
    ],
  },
  backups: [21, 20, 19, 18, 17, 16, 14, 12].map((day, index) => ({
    id: `BK-202612${day}-0200`, kind: index % 2 ? 'Tệp' : 'Database', at: stamp(day, '02:00'),
    mb: [682, 1120, 676, 1100, 674, 1080, 668, 0][index], status: index === 7 ? 'failed' : 'complete',
  })),
  restores: [
    { id: 'RS-3', backupId: 'BK-20261219-0200', kind: 'Database', at: stamp(20, '15:30'), environment: testEnvironment, result: 'passed', note: 'Kết quả kiểm thử mẫu.' },
    { id: 'RS-2', backupId: 'BK-20261218-0200', kind: 'Tệp', at: stamp(18, '10:20'), environment: testEnvironment, result: 'passed', note: 'Kiểm thử tệp đính kèm.' },
    { id: 'RS-1', backupId: 'BK-20261214-0200', kind: 'Database', at: stamp(15, '14:05'), environment: testEnvironment, result: 'passed', note: 'Kiểm thử phục hồi định kỳ.' },
  ],
};

export const monitoringFixture = {
  connections: [79, 79, 81, 82, 84, 86, 83, 85, 88, 85, 83, 84, 86, 90, 88, 85, 85, 86],
  latency: [104, 99, 102, 110, 104, 107, 96, 115, 99, 100, 113, 128, 112, 98, 112, 119, 121, 124],
  reconnect: 3.2, failoverAt: null as string | null,
  checkedAt: stamp(21, '15:42'),
  response: [112, 118, 24, 16, 37],
};
