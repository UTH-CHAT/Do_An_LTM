import { useId, useState } from 'react';
import { ChartNoAxesColumnIncreasing } from 'lucide-react';
import { adminPeriods, type AdminOverview, type AdminPeriod } from '@/data/adminMock';

const width = 720;
const height = 148;
const ticks = [100, 80, 60, 40, 20, 0];

export function WebSocketChart({ sessions, period, onPeriodChange }: {
  sessions: AdminOverview['sessions'];
  period: AdminPeriod;
  onPeriodChange: (period: AdminPeriod) => void;
}) {
  const gradient = useId();
  const [point, setPoint] = useState<number | null>(null);
  const max = Math.max(100, Math.ceil(Math.max(...sessions.map(session => session.count)) / 20) * 20);
  const y = (count: number) => height * (1 - count / max);
  const x = (index: number) => width * index / Math.max(1, sessions.length - 1);
  const points = sessions.map(({ count }, index) => [x(index), y(count)] as const);
  const path = points.reduce((line, [currentX, currentY], index) => {
    if (index === 0) return `M ${currentX} ${currentY}`;
    const [previousX, previousY] = points[index - 1];
    const middle = (previousX + currentX) / 2;
    return `${line} C ${middle} ${previousY}, ${middle} ${currentY}, ${currentX} ${currentY}`;
  }, '');
  const current = point === null ? null : sessions[point];
  const labels = period === 'day'
    ? Array.from({ length: 12 }, (_, index) => ({
      label: String(index * 2).padStart(2, '0') + ':00',
      position: index / 12 * 100,
    }))
    : sessions.map(({ label }, index) => ({ label, position: x(index) / width * 100 }))
      .filter((_, index) => index % Math.max(1, Math.ceil(sessions.length / 7)) === 0);

  return <section className="admin-card admin-chart">
    <div className="admin-card-heading">
      <h2><ChartNoAxesColumnIncreasing aria-hidden="true" />Lưu lượng kết nối</h2>
      <select aria-label="Khoảng thời gian lưu lượng" value={period} onChange={event => {
        const next = adminPeriods.find(option => option.value === event.target.value);
        if (next) {
          setPoint(null);
          onPeriodChange(next.value);
        }
      }}>
        {adminPeriods.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
    <p className="admin-chart-target">Mục tiêu: <strong>50–100 phiên đồng thời</strong></p>
    {sessions.length === 0 ? <p className="admin-empty">Chưa có dữ liệu kết nối cho khoảng thời gian này.</p> :
      <div className="admin-chart-body">
        <span className="admin-axis-title">Phiên đồng thời</span>
        <div className="admin-axis-y" aria-hidden="true">
          {ticks.map(tick => <span key={tick} style={{ top: `${100 - tick}%` }}>{tick * max / 100}</span>)}
        </div>
        <div className="admin-plot" onPointerMove={event => {
          const { left, width: plotWidth } = event.currentTarget.getBoundingClientRect();
          const index = Math.round((event.clientX - left) / plotWidth * (sessions.length - 1));
          setPoint(Math.max(0, Math.min(index, sessions.length - 1)));
        }} onPointerLeave={() => setPoint(null)}>
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id={gradient} x2="0%" y2="100%"><stop stopColor="#53bc72" stopOpacity=".65" /><stop offset="1" stopColor="#53bc72" stopOpacity=".06" /></linearGradient></defs>
            <rect className="admin-target-zone" x="0" y={y(100)} width={width} height={y(50) - y(100)} />
            {ticks.map(tick => <line className="admin-gridline" key={tick} x1="0" x2={width} y1={y(tick * max / 100)} y2={y(tick * max / 100)} />)}
            {[50, 100].map(tick => <line className="admin-target-line" key={tick} x1="0" x2={width} y1={y(tick)} y2={y(tick)} />)}
            <path d={`${path} L ${x(points.length - 1)} ${height} H 0 Z`} fill={`url(#${gradient})`} />
            <path className="admin-area-line" d={path} />
            {current && point !== null && <line className="admin-guide" x1={x(point)} x2={x(point)} y1="0" y2={height} />}
          </svg>
          <input type="range" min="0" max={sessions.length - 1} value={current && point !== null ? point : 0}
            aria-label="Điểm dữ liệu kết nối" aria-valuetext={`${(current ?? sessions[0]).label}, ${(current ?? sessions[0]).count} phiên`}
            onFocus={() => setPoint(0)} onBlur={() => setPoint(null)} onChange={event => setPoint(Number(event.target.value))} />
          {current && point !== null && <div className="admin-chart-tooltip" aria-hidden="true" style={{
            left: `${Math.min(88, Math.max(12, x(point) / width * 100))}%`,
            top: `${Math.max(28, y(current.count) / height * 100)}%`,
          }}>{current.label} · <strong>{current.count} phiên</strong></div>}
        </div>
        <div className="admin-axis-x" aria-hidden="true">{labels.map(({ label, position }) =>
          <span key={label} style={{ left: `${position}%` }}>{label}</span>)}</div>
      </div>}
  </section>;
}
