import { useEffect, useId, useState } from 'react';
import { Activity, ArrowRightLeft, Clock3, Database, HardDrive, Layers3, Radio, RefreshCw, Server } from 'lucide-react';
import { formatDateTime, formatNumber } from '@/data/adminTypes';
import { useAdminSession } from '@/hooks/useAdminRecords';
import { loadMonitoring } from '@/services/admin';
import { DataState, OperationHeading, OperationPanel, OperationStat, OperationTable, RefreshButton, StatusPill } from './AdminOperationUI';

type Snapshot = Awaited<ReturnType<typeof loadMonitoring>>;
const serviceIcons = [Server, Server, Database, Radio, HardDrive];
const stateLabels = { active: 'Hoạt động bình thường', ready: 'Sẵn sàng', offline: 'Mất kết nối', error: 'Lỗi' };
const plotWidth = 600;
const plotHeight = 136;
const sampleTime = (index: number, length: number) => {
  const minutes = 14 * 60 + 45 + Math.round(55 * index / Math.max(1, length - 1));
  return [Math.floor(minutes / 60), minutes % 60].map(value => String(value).padStart(2, '0')).join(':');
};

function MonitoringChart({ title, values, unit, ticks, target, note }: {
  title: string; values: number[]; unit: string; ticks: number[]; target?: number; note?: string;
}) {
  const gradient = useId();
  const [point, setPoint] = useState<number>();
  const maximum = ticks[0];
  const minimum = ticks[ticks.length - 1];
  const toY = (value: number) => (maximum - value) / (maximum - minimum) * plotHeight;
  const toX = (index: number) => index / Math.max(1, values.length - 1) * plotWidth;
  const points = values.map((value, index) => toX(index) + ',' + toY(value)).join(' ');
  const active = point ?? values.length - 1;
  const description = sampleTime(active, values.length) + ' · ' + values[active] + ' ' + unit;

  return <OperationPanel title={title}>
    <p className="ao-chart-unit">{note ?? unit}</p>
    {values.length === 0 ? <p className="ao-empty">Chưa có số liệu.</p> : <div className="ao-monitor-chart">
      <div className="ao-monitor-y" aria-hidden="true">{ticks.map(tick => <span key={tick} style={{ top: toY(tick) / plotHeight * 100 + '%' }}>{tick}</span>)}</div>
      <div className="ao-monitor-plot" onPointerMove={event => {
        const rect = event.currentTarget.getBoundingClientRect();
        setPoint(Math.max(0, Math.min(values.length - 1, Math.round((event.clientX - rect.left) / rect.width * (values.length - 1)))));
      }} onPointerLeave={() => setPoint(undefined)}>
        <svg viewBox={`0 0 ${plotWidth} ${plotHeight}`} aria-hidden="true" preserveAspectRatio="none">
          <defs><linearGradient id={gradient} x2="0%" y2="100%"><stop stopColor="#52b34e" stopOpacity=".36" /><stop offset="1" stopColor="#52b34e" stopOpacity=".08" /></linearGradient></defs>
          {ticks.map(tick => <line className="ao-chart-grid" key={tick} x1="0" x2={plotWidth} y1={toY(tick)} y2={toY(tick)} />)}
          {target !== undefined && <line className="ao-chart-target" x1="0" x2={plotWidth} y1={toY(target)} y2={toY(target)} />}
          <polygon points={`0,${plotHeight} ${points} ${toX(values.length - 1)},${plotHeight}`} fill={`url(#${gradient})`} />
          <polyline className="ao-chart-line" points={points} />
          {point !== undefined && <line className="ao-chart-guide" x1={toX(active)} x2={toX(active)} y1="0" y2={plotHeight} />}
        </svg>
        {target !== undefined && <span className="ao-target-label" style={{ top: toY(target) / plotHeight * 100 + '%' }}>Mục tiêu: {target} {unit}</span>}
        <input type="range" min={0} max={values.length - 1} value={active} aria-label={title} aria-valuetext={description}
          onChange={event => setPoint(Number(event.target.value))} onFocus={() => setPoint(active)} onBlur={() => setPoint(undefined)} />
        <span className="ao-monitor-tooltip" aria-hidden="true" style={{
          left: Math.max(14, Math.min(86, toX(active) / plotWidth * 100)) + '%', top: Math.max(24, toY(values[active]) / plotHeight * 100) + '%',
        }}>{description}</span>
      </div>
      <div className="ao-monitor-x" aria-hidden="true">{[0, 11, 22, 33, 44, 55].map(minute =>
        <span key={minute}>{sampleTime(minute, 56)}</span>)}</div>
    </div>}
  </OperationPanel>;
}

export function AdminMonitoring() {
  const { account } = useAdminSession();
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    loadMonitoring(account, version > 0).then(data => {
      if (active) { setSnapshot(data); setLoading(false); }
    }).catch(() => {
      if (active) { setError('Không thể tải dữ liệu giám sát.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [account, version]);

  function refresh() {
    setLoading(true);
    setError('');
    setVersion(value => value + 1);
  }

  const available = snapshot?.services.filter(service => service.state === 'active' || service.state === 'ready').length ?? 0;
  const stable = Boolean(snapshot && available === snapshot.services.length);
  const connections = snapshot?.connections.at(-1);
  const latency = snapshot?.latency.at(-1);

  return <div className="admin-operation-ui ao-page">
    <OperationHeading icon={Activity} title="Giám sát hệ thống" description="Theo dõi kết nối, hiệu năng và trạng thái dịch vụ."
      action={<div className="ao-heading-actions">{snapshot && <span>Cập nhật gần nhất: {formatDateTime(snapshot.checkedAt)}</span>}
        <RefreshButton loading={loading} onClick={refresh} /></div>}>
      {snapshot && <div className="ao-health" data-stable={stable}><i aria-hidden="true" />{stable ? 'Hệ thống đang hoạt động ổn định' : 'Một số dịch vụ cần kiểm tra'}</div>}
      <div className="ao-stats">
        <OperationStat label="Kết nối WebSocket" value={connections ?? '—'} icon={Radio} detail="Kiểm thử 50–100 phiên đồng thời" />
        <OperationStat label="Độ trễ P95" value={latency === undefined ? '—' : latency + ' ms'} icon={Clock3} detail="Mục tiêu ≤ 500 ms" />
        <OperationStat label="Reconnect" value={snapshot ? formatNumber(snapshot.reconnect) + ' giây' : '—'} icon={RefreshCw} detail="Mục tiêu ≤ 10 giây" />
        <OperationStat label="Dịch vụ khả dụng" value={snapshot ? available + '/' + snapshot.services.length : '—'} icon={Layers3} />
      </div>
    </OperationHeading>
    <DataState loading={loading} error={error} onRetry={refresh} />
    {snapshot && <>
      <div className="ao-columns ao-columns-monitor">
        <MonitoringChart title="Kết nối WebSocket theo thời gian" values={snapshot.connections} unit="kết nối" ticks={[100, 90, 80, 70, 60, 50]} note="Số kết nối" />
        <MonitoringChart title="Độ trễ nhắn tin P95" values={snapshot.latency} unit="ms" ticks={[600, 500, 400, 300, 200, 100, 0]} target={500} note="Độ trễ (ms)" />
      </div>
      <div className="ao-columns ao-columns-monitor">
        <OperationPanel title="Tình trạng dịch vụ">
          <OperationTable label="Tình trạng dịch vụ" headers={['Dịch vụ', 'Trạng thái', 'Phản hồi', 'Kiểm tra gần nhất']}
            empty={snapshot.services.length ? undefined : 'Chưa có dữ liệu dịch vụ.'}>
            {snapshot.services.map((service, index) => {
              const Icon = serviceIcons[index] ?? Server;
              return <tr key={service.name}><th scope="row"><span className="ao-inline"><Icon size={18} />{service.name}</span></th>
                <td><StatusPill tone={service.state === 'error' || service.state === 'offline' ? 'danger' : 'success'}>
                  {index === 1 && service.state === 'active' ? 'Sẵn sàng' : stateLabels[service.state]}
                </StatusPill></td><td>{service.response} ms</td><td>{formatDateTime(service.checkedAt)}</td>
              </tr>;
            })}
          </OperationTable>
        </OperationPanel>
        <OperationPanel title="Failover ứng dụng">
          <div className="ao-failover" aria-label="Backend chính và dự phòng dùng chung cơ sở dữ liệu">
            {snapshot.services.slice(0, 2).map(service => <div key={service.name} className="ao-node" data-serving={service.serving}>
              <Server size={23} aria-hidden="true" /><div><strong>{service.name}</strong><span>{service.serving ? 'Đang phục vụ' : 'Sẵn sàng'}</span></div>
            </div>)}
            <span className="ao-failover-lines" aria-hidden="true" />
            <div className="ao-node ao-node-db"><Database size={23} aria-hidden="true" /><div><strong>Database dùng chung</strong>
              <span>{snapshot.services[2] ? stateLabels[snapshot.services[2].state] : 'Chưa có dữ liệu'}</span></div></div>
          </div>
          <p className="ao-failover-note"><ArrowRightLeft size={17} aria-hidden="true" />Lần chuyển đổi gần nhất: {snapshot.failoverAt ? formatDateTime(snapshot.failoverAt) : 'chưa ghi nhận'}</p>
        </OperationPanel>
      </div>
    </>}
  </div>;
}
