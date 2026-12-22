import { useState } from 'react';
import { CalendarDays, Check, Database, FileText, Folder, HardDrive, History, Plus, RotateCcw, ShieldCheck, TriangleAlert } from 'lucide-react';
import {
  backupStates, formatDateTime, formatSize, inDateRange, testEnvironment, type Backup, type BackupKind,
} from '@/data/adminTypes';
import { useAdminRecords } from '@/hooks/useAdminRecords';
import { isSystemAdmin } from '@/services/admin';
import {
  DataState, DateRange, OperationDialog, OperationHeading, OperationPanel, OperationStat, OperationTable, OperationToast, StatusPill,
} from './AdminOperationUI';

type BackupDialog = { kind: 'create' } | { kind: 'details' | 'restore'; backup: Backup };

function DataKind({ kind }: { kind: BackupKind }) {
  const Icon = kind === 'Database' ? Database : Folder;
  return <span className="ao-inline"><Icon size={16} aria-hidden="true" />{kind}</span>;
}

export function AdminBackups() {
  const { account, data, loading, error, pending, notice, clearNotice, refresh, execute } = useAdminRecords();
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [environment, setEnvironment] = useState(testEnvironment as string);
  const [newKind, setNewKind] = useState<BackupKind>('Database');
  const [confirmed, setConfirmed] = useState(false);
  const [dialog, setDialog] = useState<BackupDialog>();
  const backups = data?.backups ?? [];
  const available = backups.filter(backup => backup.status === 'complete');
  const filtered = backups.filter(backup => (!kind || backup.kind === kind) && (!status || backup.status === status) && inDateRange(backup.at, start, end));
  const selected = filtered.find(backup => backup.id === selectedId && backup.status === 'complete')
    ?? filtered.find(backup => backup.status === 'complete');
  const restoreTests = data?.restores.find(item => item.result !== 'simulated');
  const canOperate = isSystemAdmin(account);
  const invalidRange = Boolean(start && end && start > end);

  return <div className="admin-operation-ui ao-page">
    <OperationHeading icon={Database} title="Sao lưu & phục hồi" description="Quản lý bản sao lưu và kiểm tra khả năng phục hồi dữ liệu."
      action={<button type="button" className="ao-button ao-primary" disabled={!canOperate || !data || pending} onClick={() => {
        setNewKind('Database'); setDialog({ kind: 'create' });
      }}><Plus size={18} aria-hidden="true" />Tạo bản sao lưu</button>}>
      <div className="ao-stats">
        <OperationStat icon={CalendarDays} label="Sao lưu gần nhất" value={available[0] ? formatDateTime(available[0].at) : '—'} />
        <OperationStat icon={Database} label="Bản sao lưu khả dụng" value={available.length} />
        <OperationStat icon={HardDrive} label="Tổng dung lượng" value={formatSize(available.reduce((total, backup) => total + backup.mb, 0))} />
        <OperationStat icon={ShieldCheck} label="Kiểm thử phục hồi" value={restoreTests?.result === 'passed' ? 'Thành công' : restoreTests ? 'Thất bại' : '—'}
          detail={restoreTests ? formatDateTime(restoreTests.at) : undefined} />
      </div>
    </OperationHeading>
    <DataState loading={loading} error={error} onRetry={refresh} />
    <div className="ao-columns">
      <OperationPanel title="Danh sách bản sao lưu" icon={CalendarDays}>
        <div className="ao-filters">
          <select aria-label="Loại dữ liệu sao lưu" value={kind} onChange={event => setKind(event.target.value)}>
            <option value="">Tất cả loại</option><option>Database</option><option>Tệp</option>
          </select>
          <select aria-label="Trạng thái bản sao lưu" value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">Tất cả trạng thái</option>{Object.entries(backupStates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <DateRange start={start} end={end} setStart={setStart} setEnd={setEnd} />
        </div>
        {invalidRange && <p className="ao-alert" role="alert">Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.</p>}
        {data && <OperationTable label="Danh sách bản sao lưu" headers={['Mã bản sao lưu', 'Loại dữ liệu', 'Thời gian tạo', 'Dung lượng', 'Trạng thái', 'Thao tác']}
          empty={filtered.length ? undefined : 'Không có bản sao lưu phù hợp.'}>
          {filtered.map(backup => <tr key={backup.id} data-selected={selected?.id === backup.id}>
            <th scope="row">{backup.id}</th><td><DataKind kind={backup.kind} /></td><td>{formatDateTime(backup.at)}</td><td>{formatSize(backup.mb)}</td>
            <td><StatusPill tone={backup.status === 'complete' ? 'success' : backup.status === 'failed' ? 'danger' : 'warning'}>
              {backup.simulated ? 'Bản demo' : backupStates[backup.status]}
            </StatusPill></td>
            <td><div className="ao-inline">
              <button type="button" className="ao-link" title="Xem chi tiết" aria-label={'Chi tiết ' + backup.id}
                onClick={() => setDialog({ kind: 'details', backup })}><FileText size={17} /></button>
              <button type="button" className="ao-link" disabled={backup.status !== 'complete'} aria-pressed={selected?.id === backup.id}
                aria-label={'Chọn phục hồi ' + backup.id} onClick={() => setSelectedId(backup.id)}><RotateCcw size={15} />Phục hồi</button>
            </div></td>
          </tr>)}
        </OperationTable>}
      </OperationPanel>
      <OperationPanel title="Phục hồi dữ liệu" icon={History}>
        <dl className="ao-details"><dt>Mã bản sao lưu</dt><dd><strong>{selected?.id ?? 'Chưa chọn'}</strong></dd>
          <dt>Loại dữ liệu</dt><dd>{selected ? <DataKind kind={selected.kind} /> : '—'}</dd>
          <dt>Môi trường phục hồi</dt><dd><select aria-label="Môi trường phục hồi" value={environment} onChange={event => setEnvironment(event.target.value)}>
            <option value={testEnvironment}>{testEnvironment}</option><option value="production" disabled>Môi trường thật</option>
          </select></dd>
        </dl>
        <p className="ao-warning"><TriangleAlert size={21} aria-hidden="true" />Phục hồi thật có thể ghi đè dữ liệu. Bản demo chỉ ghi nhận xác nhận trong môi trường thử nghiệm.</p>
        {!canOperate && <p className="ao-muted">Sao lưu và phục hồi yêu cầu vai trò SYSTEM_ADMIN.</p>}
        <button type="button" className="ao-button ao-center" disabled={!selected || !canOperate || pending} onClick={() => {
          if (selected) { setConfirmed(false); setDialog({ kind: 'restore', backup: selected }); }
        }}><Check size={18} aria-hidden="true" />Xem trước & xác nhận</button>
      </OperationPanel>
    </div>
    <OperationPanel title="Lịch sử phục hồi" icon={History}>
      <OperationTable label="Lịch sử phục hồi" headers={['Thời gian thực hiện', 'Mã bản sao lưu', 'Loại dữ liệu', 'Môi trường phục hồi', 'Kết quả', 'Ghi chú']}
        empty={data?.restores.length ? undefined : 'Chưa có lịch sử phục hồi.'}>
        {data?.restores.map(item => <tr key={item.id}><td>{formatDateTime(item.at)}</td><td>{item.backupId}</td><td><DataKind kind={item.kind} /></td>
          <td>{item.environment}</td><td><StatusPill tone={item.result === 'simulated' ? 'neutral' : item.result === 'failed' ? 'danger' : 'success'}>
            {item.result === 'simulated' ? 'Đã mô phỏng' : item.result === 'passed' ? 'Thành công (mẫu)' : 'Thất bại (mẫu)'}
          </StatusPill></td><td>{item.note}</td>
        </tr>)}
      </OperationTable>
    </OperationPanel>
    {dialog && <OperationDialog title={dialog.kind === 'create' ? 'Tạo bản sao lưu demo' : dialog.kind === 'restore' ? 'Xác nhận mô phỏng phục hồi' : 'Chi tiết bản sao lưu'}
      description={dialog.kind === 'restore' ? 'Phục hồi thật có thể ghi đè dữ liệu. Xác nhận này không phục hồi dữ liệu thật.' : 'Thông tin trong môi trường minh họa.'}
      onClose={() => setDialog(undefined)} pending={pending} disabled={dialog.kind === 'restore' && !confirmed}
      onSubmit={dialog.kind === 'details' ? undefined : async () => {
        if (dialog.kind === 'create') {
          await execute({ kind: 'backup', dataKind: newKind });
          setStart(''); setEnd(''); setKind(''); setStatus('');
        } else if (confirmed) await execute({ kind: 'restore', id: dialog.backup.id, environment });
      }}>
      {dialog.kind === 'create' ? <label>Loại dữ liệu<select value={newKind} onChange={event => setNewKind(event.target.value === 'Tệp' ? 'Tệp' : 'Database')}>
        <option>Database</option><option>Tệp</option>
      </select></label> : <dl className="ao-details">
        <dt>Mã bản sao lưu</dt><dd>{dialog.backup.id}</dd><dt>Loại dữ liệu</dt><dd>{dialog.backup.kind}</dd>
        <dt>Thời gian tạo</dt><dd>{formatDateTime(dialog.backup.at)}</dd><dt>Dung lượng</dt><dd>{formatSize(dialog.backup.mb)}</dd>
        {dialog.kind === 'details' ? <><dt>Trạng thái</dt><dd>{dialog.backup.simulated ? 'Bản demo' : backupStates[dialog.backup.status]}</dd></>
          : <><dt>Môi trường</dt><dd>{environment}</dd></>}
      </dl>}
      {dialog.kind === 'restore' && <label className="ao-checkbox"><input type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
        Tôi hiểu nguy cơ ghi đè và chỉ xác nhận mô phỏng.</label>}
    </OperationDialog>}
    <OperationToast message={notice} onClose={clearNotice} />
  </div>;
}
