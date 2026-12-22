import { useRef, useState } from 'react';
import { Ban, Check, Eye, KeyRound, LockKeyhole, MoreHorizontal, Plus, Search, ShieldCheck, Unlock, Users } from 'lucide-react';
import { accountStates, countAccounts, formatDate, formatNumber, roleNames, searchable, paginate, type AdminAccount, type Role } from '@/data/adminTypes';
import { roleDescriptions } from '@/data/adminOperationsMock';
import { useAdminRecords } from '@/hooks/useAdminRecords';
import { canManageAccount, isSystemAdmin, type AdminOperation } from '@/services/admin';
import {
  DataState, OperationDialog, OperationHeading, OperationStat, OperationTable, OperationToast,
  Pagination, RefreshButton, StatusPill,
} from './AdminOperationUI';

type AccountAction = 'view' | 'role' | 'lock' | 'disable' | 'reset';
const roles = Object.keys(roleNames) as Role[];
const size = 7;

export function AdminAccounts() {
  const { account, data, loading, error, pending, notice, clearNotice, refresh, execute } = useAdminRecords();
  const [tab, setTab] = useState<'list' | 'roles'>('list');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [requestedPage, setPage] = useState(1);
  const [dialog, setDialog] = useState<{ action: AccountAction; user: AdminAccount } | { action: 'issue' }>();
  const [value, setValue] = useState('');
  const [menu, setMenu] = useState<{ user: AdminAccount; top: number; left: number }>();
  const popover = useRef<HTMLDivElement>(null);
  const counts = countAccounts(data?.accounts ?? []);
  const query = searchable(search.trim());
  const filtered = (data?.accounts ?? []).filter(person =>
    (!roleFilter || person.role === roleFilter) && (!stateFilter || person.status === stateFilter)
    && searchable([person.name, person.id, person.email].join(' ')).includes(query));
  const { page, pages, rows } = paginate(filtered, requestedPage, size);
  const eligible = data?.directory.filter(person => !data.accounts.some(existing => existing.id === person.id)) ?? [];

  function open(action: AccountAction, user: AdminAccount) {
    popover.current?.hidePopover();
    setValue(user.role);
    setDialog({ action, user });
  }

  function openMenu(button: HTMLButtonElement, user: AdminAccount) {
    const rect = button.getBoundingClientRect();
    setMenu({ user, left: Math.max(8, rect.right - 208), top: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 228)) });
    popover.current?.showPopover();
  }

  const headings = {
    issue: 'Cấp tài khoản', view: 'Chi tiết tài khoản', role: 'Đổi vai trò',
    lock: dialog && 'user' in dialog && dialog.user.status === 'locked' ? 'Mở khóa tài khoản' : 'Khóa tài khoản',
    disable: 'Vô hiệu hóa tài khoản', reset: 'Khôi phục mật khẩu',
  };

  async function confirm() {
    if (!dialog) return;
    let operation: AdminOperation;
    if (dialog.action === 'issue') operation = { kind: 'issue', id: value };
    else {
      const { user, action } = dialog;
      if (action === 'view') return;
      if (action === 'role') {
        const role = roles.find(item => item === value);
        if (!role) throw new Error('Hãy chọn vai trò hợp lệ.');
        operation = { kind: 'role', id: user.id, role };
      } else if (action === 'reset') operation = { kind: 'reset', id: user.id };
      else operation = { kind: 'state', id: user.id, state: action === 'disable' ? 'disabled' : user.status === 'locked' ? 'active' : 'locked' };
    }
    await execute(operation);
  }

  return <div className="admin-operation-ui ao-page">
    <OperationHeading icon={Users} title="Tài khoản & phân quyền" description="Quản lý tài khoản được cấp và quyền truy cập hệ thống."
      action={<button type="button" className="ao-button ao-primary" disabled={!data || pending || eligible.length === 0} onClick={() => { setValue(''); setDialog({ action: 'issue' }); }}>
        <Plus size={18} aria-hidden="true" />Cấp tài khoản
      </button>}>
      <div className="ao-stats">
        <OperationStat icon={Users} label="Tổng tài khoản" value={formatNumber(data?.accounts.length ?? 0)} />
        <OperationStat icon={Check} label="Đang hoạt động" value={formatNumber(counts.active)} />
        <OperationStat icon={LockKeyhole} label="Bị khóa" value={formatNumber(counts.locked)} tone="danger" />
        <OperationStat icon={Ban} label="Vô hiệu hóa" value={formatNumber(counts.disabled)} tone="neutral" />
      </div>
    </OperationHeading>
    <section className="admin-card ao-panel">
      <div className="ao-tabs" aria-label="Nội dung quản lý tài khoản">
        <button type="button" aria-pressed={tab === 'list'} onClick={() => setTab('list')}>Danh sách tài khoản ({formatNumber(data?.accounts.length ?? 0)})</button>
        <button type="button" aria-pressed={tab === 'roles'} onClick={() => setTab('roles')}>Vai trò & quyền hạn</button>
      </div>
      <DataState loading={loading} error={error} onRetry={refresh} />
      {tab === 'roles' ? <OperationTable label="Vai trò hệ thống" headers={['Vai trò', 'Mã vai trò', 'Quyền hạn']}>
        {roles.map(role => <tr key={role}><th scope="row">{roleNames[role]}</th><td><code>{role}</code></td><td>{roleDescriptions[role].join(' ')}</td></tr>)}
      </OperationTable> : <>
        <div className="ao-filters">
          <label className="ao-search"><Search size={17} aria-hidden="true" /><input aria-label="Tìm tài khoản" placeholder="Tìm tên, mã định danh hoặc email EDU"
            value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
          <select aria-label="Lọc vai trò" value={roleFilter} onChange={event => { setRoleFilter(event.target.value); setPage(1); }}>
            <option value="">Tất cả vai trò</option>{roles.map(role => <option value={role} key={role}>{roleNames[role]}</option>)}
          </select>
          <select aria-label="Lọc trạng thái tài khoản" value={stateFilter} onChange={event => { setStateFilter(event.target.value); setPage(1); }}>
            <option value="">Tất cả trạng thái</option>{Object.entries(accountStates).map(([state, label]) => <option value={state} key={state}>{label}</option>)}
          </select>
          <div className="ao-push"><RefreshButton loading={loading} onClick={refresh} /></div>
        </div>
        {data && <><OperationTable label="Danh sách tài khoản" headers={['Người dùng', 'Mã định danh', 'Vai trò', 'Trạng thái', 'Ngày cấp', 'Thao tác']}
          empty={rows.length ? undefined : 'Không tìm thấy tài khoản phù hợp.'}>
          {rows.map(user => <tr key={user.id}>
            <th scope="row"><div className="ao-person"><span aria-hidden="true">{user.name.split(' ').slice(-2).map(part => part[0]).join('')}</span>
              <div><strong>{user.name}</strong><small>{user.email}</small></div>
            </div></th>
            <td>{user.id}</td><td><span className="ao-role"><ShieldCheck size={15} aria-hidden="true" />{roleNames[user.role]}</span></td>
            <td><StatusPill tone={user.status === 'locked' ? 'danger' : user.status === 'disabled' ? 'neutral' : 'success'}>{accountStates[user.status]}</StatusPill></td>
            <td>{formatDate(user.issuedAt)}</td><td><button type="button" className="ao-button ao-more" aria-label={'Thao tác ' + user.id}
              aria-haspopup="true" onClick={event => openMenu(event.currentTarget, user)}><MoreHorizontal size={18} /></button></td>
          </tr>)}
        </OperationTable>
        <Pagination page={page} pages={pages} size={size} total={filtered.length} onPage={setPage} /></>}
      </>}
    </section>
    <div ref={popover} popover="auto" className="ao-account-menu" style={menu ? { top: menu.top, left: menu.left } : undefined}>
      {menu && <>
        <button type="button" onClick={() => open('view', menu.user)}><Eye size={16} />Xem chi tiết</button>
        {canManageAccount(account, menu.user) && menu.user.status !== 'disabled' && <>
          <button type="button" onClick={() => open('role', menu.user)}><ShieldCheck size={16} />Đổi vai trò</button>
          <button type="button" onClick={() => open('lock', menu.user)}>{menu.user.status === 'locked' ? <Unlock size={16} /> : <LockKeyhole size={16} />}{menu.user.status === 'locked' ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}</button>
          <button type="button" onClick={() => open('reset', menu.user)}><KeyRound size={16} />Khôi phục mật khẩu</button>
          <button type="button" className="ao-danger-text" onClick={() => open('disable', menu.user)}><Ban size={16} />Vô hiệu hóa</button>
        </>}
      </>}
    </div>
    {dialog && <OperationDialog title={headings[dialog.action]} description={dialog.action === 'view' ? 'Thông tin tài khoản UTH CHAT.' : 'Thao tác áp dụng cho dữ liệu minh họa.'}
      onClose={() => setDialog(undefined)} onSubmit={dialog.action === 'view' ? undefined : confirm} pending={pending}
      disabled={(dialog.action === 'issue' && !value) || (dialog.action === 'role' && value === dialog.user.role)}>
      {dialog.action === 'issue' ? <label>Người dùng trong danh sách UTH demo
        <select required value={value} onChange={event => setValue(event.target.value)}>
          <option value="">Chọn người dùng</option>{eligible.map(person => <option key={person.id} value={person.id}>{person.id} · {person.name}</option>)}
        </select>
      </label> : <>
        <dl className="ao-details"><dt>Người dùng</dt><dd>{dialog.user.name}</dd><dt>Mã định danh</dt><dd>{dialog.user.id}</dd>
          <dt>Email</dt><dd>{dialog.user.email}</dd><dt>Vai trò</dt><dd>{roleNames[dialog.user.role]}</dd>
          <dt>Trạng thái</dt><dd>{accountStates[dialog.user.status]}</dd><dt>Ngày cấp</dt><dd>{formatDate(dialog.user.issuedAt)}</dd>
        </dl>
        {dialog.action === 'role' && <label>Vai trò mới<select value={value} onChange={event => setValue(event.target.value)}>
          {roles.filter(role => isSystemAdmin(account) || (role !== 'ADMIN' && role !== 'SYSTEM_ADMIN')).map(role => <option key={role} value={role}>{roleNames[role]}</option>)}
        </select></label>}
        {dialog.action === 'reset' && <p>Demo chỉ ghi nhận yêu cầu, không tạo mật khẩu hoặc gửi email.</p>}
        {dialog.action === 'disable' && <p className="ao-warning">Tài khoản này sẽ chuyển sang trạng thái vô hiệu hóa trong dữ liệu demo.</p>}
      </>}
    </OperationDialog>}
    <OperationToast message={notice} onClose={clearNotice} />
  </div>;
}
