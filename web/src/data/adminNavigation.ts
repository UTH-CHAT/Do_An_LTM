import { Activity, Database, LayoutGrid, NotebookText, Users, Wrench } from 'lucide-react';

export const adminSections = [
  { path: '/admin', title: 'Tổng quan', icon: LayoutGrid },
  { path: '/admin/accounts', title: 'Tài khoản & phân quyền', icon: Users },
  { path: '/admin/audit-log', title: 'Nhật ký quản trị', icon: NotebookText },
  { path: '/admin/monitoring', title: 'Giám sát hệ thống', icon: Activity },
  { path: '/admin/maintenance', title: 'Chế độ bảo trì', icon: Wrench },
  { path: '/admin/backups', title: 'Sao lưu & phục hồi', icon: Database },
] as const;
