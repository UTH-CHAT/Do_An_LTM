import { useState, type FormEvent, type ReactNode } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, RefreshCw, type LucideIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { formatNumber } from '@/data/adminTypes';

export function OperationHeading({ icon: Icon, title, description, action, children }: {
  icon: LucideIcon; title: string; description: string; action?: ReactNode; children?: ReactNode;
}) {
  return <section className="admin-card ao-heading">
    <div className="ao-heading-line"><div><Icon size={24} aria-hidden="true" /><h1>{title}</h1><p>{description}</p></div>{action}</div>
    {children}
  </section>;
}

export function OperationStat({ label, value, icon: Icon, detail, tone }: {
  label: string; value: ReactNode; icon: LucideIcon; detail?: string; tone?: 'danger' | 'neutral';
}) {
  return <div className="ao-stat" data-tone={tone}><span><Icon size={25} aria-hidden="true" /></span>
    <div><p>{label}</p><strong>{value}</strong>{detail && <small>{detail}</small>}</div>
  </div>;
}

export function OperationPanel({ title, icon: Icon, children, className = '' }: {
  title: string; icon?: LucideIcon; children: ReactNode; className?: string;
}) {
  return <section className={'admin-card ao-panel ' + className}>
    <h2>{Icon && <Icon aria-hidden="true" />}{title}</h2>{children}
  </section>;
}

export function StatusPill({ children, tone = 'success' }: { children: ReactNode; tone?: 'success' | 'danger' | 'neutral' | 'warning' }) {
  return <span className="ao-status" data-tone={tone}><i aria-hidden="true" />{children}</span>;
}

export function RefreshButton({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  return <button type="button" className="ao-button" onClick={onClick} disabled={loading}>
    <RefreshCw size={16} aria-hidden="true" />{loading ? 'Đang tải…' : 'Làm mới'}
  </button>;
}

export function DataState({ loading, error, onRetry }: { loading: boolean; error: string; onRetry: () => void }) {
  if (error) return <div className="ao-feedback" role="alert">{error} <button type="button" className="ao-button" onClick={onRetry}>Thử lại</button></div>;
  if (loading) return <p className="ao-feedback" role="status">Đang tải dữ liệu…</p>;
  return null;
}

export function OperationToast({ message, onClose }: { message: string; onClose: () => void }) {
  return message ? <div className="ao-toast"><span role="status">{message}</span>
    <button type="button" className="ao-button" onClick={onClose} aria-label="Đóng thông báo">×</button>
  </div> : null;
}

export function OperationTable({ label, headers, empty, children }: {
  label: string; headers: string[]; empty?: string; children?: ReactNode;
}) {
  return <div className="ao-table-wrap" role="region" aria-label={label} tabIndex={0}>
    <table aria-label={label}>
      <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
      <tbody>{empty ? <tr><td colSpan={headers.length} className="ao-empty">{empty}</td></tr> : children}</tbody>
    </table>
  </div>;
}


export function Pagination({ page, pages, size, total, onPage }: {
  page: number; pages: number; size: number; total: number; onPage: (page: number) => void;
}) {
  const first = Math.max(1, Math.min(page - 2, pages - 4));
  const links = Array.from({ length: Math.min(pages, 5) }, (_, index) => index + first);
  return <div className="ao-pagination">
    <span>Hiển thị {total ? formatNumber((page - 1) * size + 1) + '–' + formatNumber(Math.min(page * size, total)) : '0'} / {formatNumber(total)}</span>
    <nav aria-label="Phân trang">
      <button type="button" aria-label="Trang đầu" disabled={page === 1} onClick={() => onPage(1)}><ChevronFirst size={16} /></button>
      <button type="button" aria-label="Trang trước" disabled={page === 1} onClick={() => onPage(page - 1)}><ChevronLeft size={16} /></button>
      {links.map(number => <button type="button" key={number} aria-label={'Trang ' + number} aria-current={page === number ? 'page' : undefined}
        onClick={() => onPage(number)}>{number}</button>)}
      <button type="button" aria-label="Trang sau" disabled={page === pages} onClick={() => onPage(page + 1)}><ChevronRight size={16} /></button>
      <button type="button" aria-label="Trang cuối" disabled={page === pages} onClick={() => onPage(pages)}><ChevronLast size={16} /></button>
    </nav>
  </div>;
}

export function DateRange({ start, end, setStart, setEnd }: {
  start: string; end: string; setStart: (value: string) => void; setEnd: (value: string) => void;
}) {
  return <div className="ao-date-range">
    <label>Từ <input type="date" aria-label="Từ ngày" value={start} max={end || undefined} onChange={event => setStart(event.target.value)} /></label>
    <label>Đến <input type="date" aria-label="Đến ngày" value={end} min={start || undefined} onChange={event => setEnd(event.target.value)} /></label>
  </div>;
}

export function OperationDialog({ title, description, onClose, children, confirm, onSubmit, pending, disabled }: {
  title: string; description: string; onClose: () => void; children?: ReactNode;
  confirm?: string; onSubmit?: () => Promise<void>; pending?: boolean; disabled?: boolean;
}) {
  const [error, setError] = useState('');
  const [opener] = useState(() => document.activeElement instanceof HTMLElement ? document.activeElement : null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onSubmit || pending || disabled) return;
    setError('');
    try { await onSubmit(); onClose(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Không thể thực hiện thao tác.'); }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent className="admin-operation-ui ao-dialog" onCloseAutoFocus={event => {
      if (opener?.isConnected) { event.preventDefault(); opener.focus(); }
    }}>
      <DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription>
      <form className="ao-dialog-form" onSubmit={submit}>
        {children}
        {error && <p className="ao-alert" role="alert">{error}</p>}
        <div className="ao-dialog-actions">
          <button type="button" className="ao-button" onClick={onClose} disabled={pending}>{onSubmit ? 'Hủy' : 'Đóng'}</button>
          {onSubmit && <button className="ao-button ao-primary" disabled={pending || disabled}>{pending ? 'Đang xử lý…' : confirm || 'Xác nhận'}</button>}
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
