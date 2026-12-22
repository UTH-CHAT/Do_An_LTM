import { createBrowserRouter } from 'react-router-dom';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { AdminAccounts } from '@/components/admin/AdminAccounts';
import { AdminAuditLog } from '@/components/admin/AdminAuditLog';
import { AdminMonitoring } from '@/components/admin/AdminMonitoring';
import { AdminMaintenance } from '@/components/admin/AdminMaintenance';
import { AdminBackups } from '@/components/admin/AdminBackups';
import '@/styles/adminOperations.css';
import { AdminSectionPage } from '@/layouts/AdminLayout';
import { MainLayout } from '@/layouts/MainLayout';
import { Home } from '@/pages/Home';
import { AdminPortal, LoginPortalPage } from '@/pages/LoginPortalPage';
import { NotFound } from '@/pages/NotFound';

export const router = createBrowserRouter([
  { path: '/', element: <Home /> },
  {
    element: <LoginPortalPage />,
    children: [
      { path: '/login', element: <></> },
      { path: '/chat', element: <></> },
      { path: '/groups', element: <></> },
      {
        path: '/admin',
        element: <AdminPortal />,
        children: [
          { index: true, element: <AdminDashboard /> },
          { path: 'accounts', element: <AdminAccounts /> },
          { path: 'audit-log', element: <AdminAuditLog /> },
          { path: 'monitoring', element: <AdminMonitoring /> },
          { path: 'maintenance', element: <AdminMaintenance /> },
          { path: 'backups', element: <AdminBackups /> },
          { path: '*', element: <AdminSectionPage title="Không tìm thấy trang quản trị" /> },
        ],
      },
    ],
  },
  {
    element: <MainLayout />,
    children: [{ path: '*', element: <NotFound /> }],
  },
]);
