import { useState } from 'react';
import { CheckCircle2, ChevronRight, CircleX, Info, Layers3, NotebookText, RotateCcw, Search } from 'lucide-react';
import { formatDate, formatDateTime, inDateRange, searchable, paginate } from '@/data/adminTypes';
import { useAdminRecords } from '@/hooks/useAdminRecords';
import {
  DataState, DateRange, OperationHeading, OperationPanel, OperationStat, OperationTable,
  Pagination, RefreshButton, StatusPill,
} from './AdminOperationUI';

const size = 8;

export function AdminAuditLog() {
  const { date, data, loading, error, refresh } = useAdminRecords();
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [result, setResult] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [requestedPage, setPage] = useState(1);
  const [selectedId, setSelected] = useState('');
  const events = data?.audit ?? [];
  const selectedDay = formatDate(date + 'T12:00:00+07:00');
  const today = events.filter(event => formatDate(event.at) === selectedDay);
  const successful = today.filter(event => event.success).length;
  const query = searchable(search.trim());
  const filtered = events.filter(event => searchable(event.id + ' ' + event.actor).includes(query)
    && (!action || event.action === action) && (!result || event.success === (result === 'success'))
    && inDateRange(event.at, start, end));
  const { page, pages, rows } = paginate(filtered, requestedPage, size);
  const selected = rows.find(event => event.id === selectedId) ?? rows[0];
  const invalidRange = Boolean(start && end && start > end);

  return <div className="admin-operation-ui ao-page">
    <OperationHeading icon={NotebookText} title="Nhật ký quản trị" description={'Tra cứu lịch sử thao tác của quản trị viên · ' + selectedDay}
      action={<RefreshButton loading={loading} onClick={refresh} />}>
      <div className="ao-stats ao-stats-three">
        <OperationStat icon={Layers3} label="Tổng sự kiện trong ngày" value={today.length} />
        <OperationStat icon={CheckCircle2} label="Thành công" value={successful} />
        <OperationStat icon={CircleX} label="Thất bại" value={today.length - successful} tone="danger" />
      </div>
    </OperationHeading>
    <DataState loading={loading} error={error} onRetry={refresh} />
    <div className="ao-columns">
      <OperationPanel title="Danh sách nhật ký quản trị" icon={NotebookText}>
        <div className="ao-filters">
          <label className="ao-search"><Search size={16} aria-hidden="true" /><input aria-label="Tìm nhật ký" placeholder="Tìm mã sự kiện hoặc người thực hiện"
            value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
          <select aria-label="Loại hành động" value={action} onChange={event => { setAction(event.target.value); setPage(1); }}>
            <option value="">Tất cả hành động</option>{[...new Set(events.map(event => event.action))].map(item => <option key={item}>{item}</option>)}
          </select>
          <select aria-label="Kết quả nhật ký" value={result} onChange={event => { setResult(event.target.value); setPage(1); }}>
            <option value="">Tất cả kết quả</option><option value="success">Thành công</option><option value="failed">Thất bại</option>
          </select>
          <DateRange start={start} end={end} setStart={value => { setStart(value); setPage(1); }} setEnd={value => { setEnd(value); setPage(1); }} />
          <button type="button" className="ao-button" onClick={() => {
            setSearch(''); setAction(''); setResult(''); setStart(''); setEnd(''); setPage(1);
          }}><RotateCcw size={15} aria-hidden="true" />Đặt lại bộ lọc</button>
        </div>
        {invalidRange && <p className="ao-alert" role="alert">Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.</p>}
        {data && <><OperationTable label="Danh sách nhật ký" headers={['Thời gian', 'Quản trị viên', 'Hành động', 'Đối tượng', 'Kết quả', 'Chi tiết']}
          empty={rows.length ? undefined : 'Không tìm thấy sự kiện phù hợp.'}>
          {rows.map(event => <tr key={event.id} data-selected={selected?.id === event.id}>
            <td>{formatDateTime(event.at)}</td><td>{event.actor}</td><td>{event.action}</td><td>{event.target}</td>
            <td><StatusPill tone={event.success ? 'success' : 'danger'}>{event.success ? 'Thành công' : 'Thất bại'}</StatusPill></td>
            <td><button type="button" className="ao-link" aria-pressed={selected?.id === event.id} aria-label={'Chi tiết ' + event.id}
              onClick={() => setSelected(event.id)}><ChevronRight size={15} />Chi tiết</button></td>
          </tr>)}
        </OperationTable><Pagination page={page} pages={pages} total={filtered.length} size={size} onPage={setPage} /></>}
      </OperationPanel>
      <OperationPanel title="Chi tiết sự kiện" icon={Info}>
        {selected ? <div className="ao-inset" aria-live="polite">
          <dl className="ao-details">
            <dt>Mã sự kiện</dt><dd><StatusPill>{selected.id}</StatusPill></dd><dt>Thời gian</dt><dd>{formatDateTime(selected.at)}</dd>
            <dt>Người thực hiện</dt><dd>{selected.actor}</dd><dt>Đối tượng</dt><dd>{selected.target}</dd>
            <dt>Hành động</dt><dd>{selected.action}</dd><dt>Kết quả</dt>
            <dd><StatusPill tone={selected.success ? 'success' : 'danger'}>{selected.success ? 'Thành công' : 'Thất bại'}</StatusPill></dd>
          </dl>
          {(selected.before || selected.after) && <div className="ao-divider"><h3><Layers3 size={18} aria-hidden="true" />Tóm tắt thay đổi</h3>
            <dl className="ao-details"><dt>Trạng thái trước</dt><dd>{selected.before ?? '—'}</dd><dt>Trạng thái sau</dt><dd>{selected.after ?? '—'}</dd></dl>
          </div>}
        </div> : <p className="ao-empty">Chưa có sự kiện để hiển thị.</p>}
      </OperationPanel>
    </div>
  </div>;
}
