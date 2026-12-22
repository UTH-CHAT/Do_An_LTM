import { useEffect, useState } from 'react';
import {
  Activity, CheckCircle2, CircleX, ChevronRight, Database, Layers3, LockKeyhole,
  NotebookText, Server, Settings, UserRoundCheck, Users, Wifi, Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { type AdminDate, type AdminOverview, type AdminPeriod, type ServiceState } from '@/data/adminMock';
import type { AdminDateContext } from '@/layouts/AdminLayout';
import { loadAdminOverview } from '@/services/admin';
import { WebSocketChart } from './WebSocketChart';

const number = new Intl.NumberFormat('vi-VN', { useGrouping: true });
const serviceLabels: Record<ServiceState, string> = {
  active: 'Hoạt động', ready: 'Sẵn sàng', offline: 'Mất kết nối', error: 'Lỗi',
};

export function StatCard({ label, value, icon: Icon, danger = false }: {
  label: string; value: number; icon: LucideIcon; danger?: boolean;
}) {
  return <div className="admin-stat" data-danger={danger}>
    <span className="admin-stat-icon"><Icon aria-hidden="true" /></span>
    <div><strong>{number.format(value)}</strong><p>{label}</p></div>
  </div>;
}

export function SystemHealthCard({ services }: Pick<AdminOverview, 'services'>) {
  const active = services.filter(service => service.state === 'active').length;
  const stable = services.length > 0 && services.every(service => service.state === 'active' || service.state === 'ready');
  return <div className="admin-hero-row">
    <section className="admin-hero">
      <svg className="admin-network" viewBox="0 0 360 175" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
        <path d="M10 175 62 133 125 154 163 92 223 101 265 64 280 25 328 18 360 5 M62 133 72 175 M125 154 203 137 223 101 312 106 328 18 M163 92 265 64 312 106 330 157 360 175 M125 154 170 175 203 137 312 106 360 84 M265 64 328 18 M280 25 292 0 M203 137 240 175 330 157 M312 106 292 175" />
        {[[62, 133], [125, 154], [163, 92], [203, 137], [223, 101], [265, 64], [280, 25], [328, 18], [312, 106], [330, 157]].map(([x, y], index) =>
          <circle key={x} cx={x} cy={y} r={index % 3 === 2 ? 5 : 3.5} />)}
      </svg>
      <div>
        <h1>Tổng quan hệ thống</h1>
        <p className="admin-hero-state"><span data-stable={stable} />{services.length === 0 ? 'Chưa có dữ liệu dịch vụ' : stable ? 'Hệ thống ổn định' : 'Hệ thống cần kiểm tra'}</p>
        <p>Theo dõi và vận hành UTH CHAT</p>
        <Link to="/admin/monitoring"><Activity aria-hidden="true" size={22} /> Giám sát hệ thống</Link>
      </div>
    </section>
    <section className="admin-card admin-health">
      <div className="admin-health-ring">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="admin-ring-track" cx="50" cy="50" r="43" />
          <circle className="admin-ring-value" cx="50" cy="50" r="43" pathLength="100" strokeDasharray={`${services.length ? active / services.length * 100 : 0} 100`} />
        </svg>
        <strong aria-label={`${active} trên ${services.length} dịch vụ hoạt động`}>{active}/{services.length}</strong>
      </div>
      <div><h2>Dịch vụ<br />hoạt động</h2><Link className="admin-text-link" to="/admin/monitoring">Xem chi tiết <ChevronRight aria-hidden="true" size={17} /></Link></div>
    </section>
  </div>;
}

export function ServiceStatus({ services }: Pick<AdminOverview, 'services'>) {
  return <section className="admin-card admin-services">
    <h2><Layers3 aria-hidden="true" />Dịch vụ hệ thống</h2>
    {services.length === 0 ? <p className="admin-empty">Chưa có dữ liệu dịch vụ.</p> :
      <ul>{services.map(service => <li key={service.name}>
        <span><Server aria-hidden="true" size={17} />{service.name}</span>
        <span className="admin-service-state" data-state={service.state}><i aria-hidden="true" /><span>{serviceLabels[service.state]}</span></span>
      </li>)}</ul>}
  </section>;
}

export function AuditLogTable({ logs }: Pick<AdminOverview, 'logs'>) {
  return <section className="admin-card admin-audit">
    <h2><NotebookText aria-hidden="true" />Nhật ký quản trị gần đây</h2>
    {logs.length === 0 ? <p className="admin-empty">Chưa có hoạt động quản trị.</p> :
      <div tabIndex={0} role="region" aria-label="Bảng nhật ký quản trị gần đây" className="admin-table-wrap">
        <table aria-label="Nhật ký quản trị gần đây">
          <thead><tr><th scope="col">Thao tác</th><th scope="col">Quản trị viên</th><th scope="col">Thời gian</th><th scope="col">Kết quả</th></tr></thead>
          <tbody>{logs.map(log => <tr key={`${log.time}-${log.action}`}>
            <td>{log.action}</td><td>{log.actor}</td><td>{log.time}</td>
            <td><span className="admin-audit-result" data-success={log.success}>
              {log.success ? <CheckCircle2 aria-hidden="true" size={17} /> : <CircleX aria-hidden="true" size={17} />}
              {log.success ? 'Thành công' : 'Thất bại'}
            </span></td>
          </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}

export function MaintenanceStatus({ maintenance }: Pick<AdminOverview, 'maintenance'>) {
  return <Link to="/admin/maintenance"><span><Wrench aria-hidden="true" />Chế độ bảo trì</span>
    <small data-warning={maintenance}>{maintenance ? 'Đang bật' : 'Đang tắt'}</small>
  </Link>;
}

export function BackupStatus({ backup }: Pick<AdminOverview, 'backup'>) {
  return <Link to="/admin/backups"><span><Database aria-hidden="true" />Sao lưu gần nhất</span><small>{backup ?? 'Chưa có'}</small></Link>;
}

type OverviewResult = { date: AdminDate; period: AdminPeriod } & (
  { status: 'success'; data: AdminOverview | null } | { status: 'error' }
);

export function AdminDashboard() {
  const { date } = useOutletContext<AdminDateContext>();
  const [period, setPeriod] = useState<AdminPeriod>('day');
  const [result, setResult] = useState<OverviewResult>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let current = true;
    loadAdminOverview(date, period).then(data => {
      if (current) setResult({ status: 'success', data, date, period });
    }).catch(() => {
      if (current) setResult({ status: 'error', date, period });
    });
    return () => { current = false; };
  }, [date, period, retry]);

  const pending = !result || result.date !== date || result.period !== period;
  if (!result || (pending && result.status === 'error')) {
    return <p className="admin-card admin-empty" role="status">Đang tải tổng quan hệ thống…</p>;
  }
  if (result.status === 'error') return <div className="admin-card admin-empty" role="alert">
    <p>Không thể tải dữ liệu tổng quan.</p>
    <button type="button" onClick={() => { setResult(undefined); setRetry(value => value + 1); }}>Thử lại</button>
  </div>;

  const { data } = result;
  if (!data) return <p className="admin-card admin-empty" role="status">Chưa có dữ liệu tổng quan.</p>;

  return <div className="admin-dashboard" aria-busy={pending}>
    <SystemHealthCard services={data.services} />
    <section className="admin-card admin-stats" aria-label="Chỉ số hệ thống">
      <StatCard label="Tổng tài khoản" value={data.counts.total} icon={Users} />
      <StatCard label="Tài khoản hoạt động" value={data.counts.active} icon={UserRoundCheck} />
      <StatCard label="Kết nối WebSocket" value={data.counts.connections} icon={Wifi} />
      <StatCard label="Tài khoản bị khóa" value={data.counts.locked} icon={LockKeyhole} danger />
    </section>
    <div className="admin-middle-row">
      <WebSocketChart key={date} sessions={data.sessions} period={period} onPeriodChange={setPeriod} />
      <ServiceStatus services={data.services} />
    </div>
    <div className="admin-bottom-row">
      <AuditLogTable logs={data.logs} />
      <section className="admin-card admin-operations">
        <h2><Settings aria-hidden="true" />Vận hành hệ thống</h2>
        <div className="admin-operation-links">
          <MaintenanceStatus maintenance={data.maintenance} />
          <BackupStatus backup={data.backup} />
        </div>
      </section>
    </div>
  </div>;
}
