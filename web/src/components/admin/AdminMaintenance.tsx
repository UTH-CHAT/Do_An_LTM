import { useState } from 'react';
import { ArrowRightLeft, Ban, Check, Clock3, CloudUpload, Database, Eye, History, Info, Layers3, Megaphone, MessageSquare, Monitor, UserRound, Wrench } from 'lucide-react';
import { formatDateTime } from '@/data/adminTypes';
import { useAdminRecords } from '@/hooks/useAdminRecords';
import { isSystemAdmin } from '@/services/admin';
import {
  DataState, OperationDialog, OperationHeading, OperationPanel, OperationTable, OperationToast, RefreshButton, StatusPill,
} from './AdminOperationUI';

const effects = [
  { label: 'Đăng nhập mới', icon: UserRound },
  { label: 'Giao dịch mới', icon: ArrowRightLeft },
  { label: 'Yêu cầu tải tệp mới', icon: CloudUpload },
  { label: 'Tin nhắn đang chờ gửi', icon: MessageSquare, pending: true },
];

export function AdminMaintenance() {
  const { account, data, loading, error, pending, notice, clearNotice, refresh, execute } = useAdminRecords();
  const [draft, setDraft] = useState<{ message: string; reason: string }>();
  const [confirm, setConfirm] = useState<boolean>();
  const state = data?.maintenance;
  const message = draft?.message ?? state?.message ?? '';
  const reason = draft?.reason ?? state?.reason ?? '';
  const allowed = isSystemAdmin(account);
  const valid = Boolean(message.trim() && reason.trim());
  const disabled = !allowed || pending || !state;
  const status = state?.enabled ? 'Đang bật' : 'Đang tắt';

  return <div className="admin-operation-ui ao-page">
    <OperationHeading icon={Wrench} title="Chế độ bảo trì" description="Kiểm soát việc tạm dừng các giao dịch mới trong thời gian bảo trì."
      action={<RefreshButton loading={loading} onClick={() => { setDraft(undefined); void refresh(); }} />} />
    <DataState loading={loading} error={error} onRetry={refresh} />
    <div className="ao-columns ao-columns-even">
      <OperationPanel title="Trạng thái bảo trì" icon={Database}>
        <div className="ao-maint-state">
          <span className="ao-feature-icon"><Monitor size={26} aria-hidden="true" /></span>
          <div><StatusPill tone={state?.enabled ? 'warning' : 'success'}>{state ? status : 'Chưa có dữ liệu'}</StatusPill>
            <p>{state?.enabled ? 'Chính sách bảo trì đang bật trong bản demo.' : 'Hệ thống tiếp nhận đăng nhập và giao dịch mới.'}</p>
          </div>
          <button type="button" className="ao-switch" role="switch" aria-checked={Boolean(state?.enabled)} aria-label="Chế độ bảo trì"
            disabled={disabled || !valid} onClick={() => setConfirm(!state?.enabled)}><span /></button>
        </div>
        <form className="ao-maint-form ao-divider" onSubmit={event => { event.preventDefault(); if (valid && !disabled) setConfirm(!state?.enabled); }}>
          <h3><Megaphone size={20} aria-hidden="true" />Thông báo cho người dùng</h3>
          <label><span className="sr-only">Nội dung thông báo</span><textarea required maxLength={400} value={message} disabled={disabled}
            onChange={event => setDraft({ message: event.target.value, reason })} /></label>
          <label>Lý do bảo trì<input required maxLength={150} value={reason} disabled={disabled}
            onChange={event => setDraft({ message, reason: event.target.value })} /></label>
          <p className="ao-muted"><Info size={16} aria-hidden="true" />{allowed ? 'Thông báo được xem trước trong bản demo.' : 'Thay đổi trạng thái yêu cầu vai trò SYSTEM_ADMIN.'}</p>
          <button className="ao-button ao-primary" disabled={disabled || !valid}><Check size={18} aria-hidden="true" />Xem trước & xác nhận {state?.enabled ? 'tắt' : 'bật'}</button>
        </form>
      </OperationPanel>
      <div className="ao-stack">
        <OperationPanel title="Ảnh hưởng khi bật bảo trì" icon={Layers3}>
          <ul className="ao-effect-list">{effects.map(({ label, icon: Icon, pending }) => <li key={label}>
            <span><Icon size={19} aria-hidden="true" />{label}</span><StatusPill tone={pending ? 'success' : 'danger'}>
              {pending ? <Clock3 size={15} /> : <Ban size={15} />}{pending ? 'Giữ ở Pending' : 'Tạm chặn'}
            </StatusPill>
          </li>)}</ul>
        </OperationPanel>
        <OperationPanel title="Xem trước thông báo" icon={Eye}>
          <div className="ao-inset ao-preview"><span className="ao-feature-icon"><Info size={25} aria-hidden="true" /></span>
            <div><h3>Hệ thống đang bảo trì</h3><p>{message || 'Nhập thông báo để xem trước.'}</p></div>
          </div>
        </OperationPanel>
      </div>
    </div>
    <OperationPanel title="Lịch sử bảo trì" icon={History}>
      <OperationTable label="Lịch sử bảo trì" headers={['Bắt đầu', 'Kết thúc', 'Người thực hiện', 'Lý do', 'Trạng thái']}
        empty={state?.history.length ? undefined : 'Chưa có lịch sử bảo trì.'}>
        {state?.history.map(entry => <tr key={entry.id}><td>{formatDateTime(entry.start)}</td><td>{entry.end ? formatDateTime(entry.end) : '—'}</td>
          <td>{entry.actor}</td><td>{entry.reason}</td><td><StatusPill tone={entry.end ? 'success' : 'warning'}>{entry.end ? 'Đã kết thúc' : 'Đang bảo trì'}</StatusPill></td>
        </tr>)}
      </OperationTable>
    </OperationPanel>
    {confirm !== undefined && <OperationDialog title={(confirm ? 'Bật' : 'Tắt') + ' chế độ bảo trì'}
      description="Xác nhận thay đổi trạng thái của bản demo. Phiên người dùng và giao dịch thật không bị ảnh hưởng." pending={pending}
      onClose={() => setConfirm(undefined)} onSubmit={async () => {
        await execute({ kind: 'maintenance', enabled: confirm, reason, message });
        setDraft(undefined);
      }}>
      <p className="ao-inset">{message}</p><p>Lý do: {reason}</p>
    </OperationDialog>}
    <OperationToast message={notice} onClose={clearNotice} />
  </div>;
}
