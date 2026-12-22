import { useState } from 'react';
import { Activity, Bell, CalendarDays, ChevronDown, LogOut, Menu, UserRound, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import logo from '@/assets/uth-chat-brand-logo.svg';
import { adminDates, type AdminDate } from '@/data/adminMock';
import { adminSections } from '@/data/adminNavigation';
import type { AuthenticatedAccount } from '@/services/login';
import '@/styles/admin.css';

type AdminLayoutProps = { account: AuthenticatedAccount; onLogout: () => void };
export type AdminDateContext = { date: AdminDate; account: AuthenticatedAccount };

export function AdminSidebar({ account, onLogout, onNavigate }: AdminLayoutProps & { onNavigate?: () => void }) {
  const role = account.roles?.includes('SYSTEM_ADMIN') ? 'SYSTEM_ADMIN' : 'ADMIN';
  return <>
    <Link to="/admin" className="admin-brand" onClick={onNavigate}><img src={logo} alt="UTH CHAT" /></Link>
    <nav aria-label="Điều hướng quản trị">
      {adminSections.map(({ path, title, icon: Icon }) => (
        <NavLink key={path} to={path} end={path === '/admin'} onClick={onNavigate}>
          <Icon aria-hidden="true" size={22} /><span>{title}</span>
        </NavLink>
      ))}
    </nav>
    <div className="admin-profile">
      <span className="admin-avatar"><UserRound aria-hidden="true" size={22} /></span>
      <div><strong>{account.displayName || account.identifier}</strong><small>{role}</small></div>
      <button type="button" className="admin-icon-button" title="Đăng xuất" aria-label="Đăng xuất" onClick={onLogout}><LogOut size={18} /></button>
    </div>
  </>;
}

export function AdminHeader({ title, date, onDateChange, onMenu }: {
  title: string; date: AdminDate; onDateChange: (date: AdminDate) => void; onMenu: () => void;
}) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  return <header className="admin-header">
    <button type="button" className="admin-icon-button admin-menu-trigger" aria-label="Mở điều hướng quản trị" onClick={onMenu}><Menu size={23} /></button>
    <nav aria-label="Đường dẫn" className="admin-breadcrumb">
      <Link to="/admin">Quản trị</Link><span aria-hidden="true">/</span><strong aria-current="page">{title}</strong>
    </nav>
    <div className="admin-header-actions">
      <em><span className="admin-demo-long">Dữ liệu minh họa</span><span className="admin-demo-short">Demo</span></em>
      <div className="admin-notifications" onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setNotificationsOpen(false);
      }} onKeyDown={event => {
        if (event.key === 'Escape') setNotificationsOpen(false);
      }}>
        <button type="button" className="admin-icon-button" aria-label="Thông báo" aria-expanded={notificationsOpen} aria-controls="admin-notification-panel" onClick={() => setNotificationsOpen(!notificationsOpen)}><Bell size={22} /></button>
        <div id="admin-notification-panel" className="admin-popover" hidden={!notificationsOpen}>
          <strong>Thông báo</strong><p>Chưa có thông báo mới.</p>
        </div>
      </div>
      <label className="admin-date">
        <CalendarDays aria-hidden="true" size={18} />
        <select aria-label="Ngày thống kê lưu lượng" value={date} onChange={event => {
          const selected = adminDates.find(option => option === event.target.value);
          if (selected) onDateChange(selected);
        }}>
          {adminDates.map(day => <option key={day} value={day}>{day.split('-').reverse().join('/')}</option>)}
        </select>
        <ChevronDown aria-hidden="true" size={15} />
      </label>
    </div>
  </header>;
}

export function AdminLayout({ account, onLogout }: AdminLayoutProps) {
  const { pathname } = useLocation();
  const [date, setDate] = useState<AdminDate>(adminDates[0]);
  const title = adminSections.find(section => section.path === pathname.replace(/\/$/, ''))?.title ?? 'Trang quản trị';
  const [drawer, setDrawer] = useState<HTMLDialogElement | null>(null);

  return <div className="admin-shell">
    <aside className="admin-sidebar"><AdminSidebar account={account} onLogout={onLogout} /></aside>
    <dialog ref={setDrawer} className="admin-drawer" aria-label="Điều hướng quản trị" onClick={event => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    }}>
      <div className="admin-sidebar-content">
        <button type="button" className="admin-icon-button admin-close" aria-label="Đóng điều hướng" onClick={() => drawer?.close()}><X size={22} /></button>
        <AdminSidebar account={account} onLogout={onLogout} onNavigate={() => drawer?.close()} />
      </div>
    </dialog>
    <div className="admin-workspace">
      <AdminHeader title={title} date={date} onDateChange={setDate} onMenu={() => drawer?.showModal()} />
      <main className="admin-main"><Outlet context={{ date, account } satisfies AdminDateContext} /></main>
    </div>
  </div>;
}

export function AdminSectionPage({ title }: { title: string }) {
  return <section className="admin-card admin-section-page">
    <Activity aria-hidden="true" size={26} />
    <h1>{title}</h1>
    <p>Chức năng này đang được chuẩn bị.</p>
    <Link className="admin-text-link" to="/admin">Về tổng quan</Link>
  </section>;
}
