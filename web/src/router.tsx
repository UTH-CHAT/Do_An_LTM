import { createBrowserRouter } from 'react-router-dom';
import { MainLayout } from '@/layouts/MainLayout';
import { Home } from '@/pages/Home';
import { LoginPortalPage } from '@/pages/LoginPortalPage';
import { NotFound } from '@/pages/NotFound';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    children: [
      { index: true, element: <Home /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/login', element: <LoginPortalPage /> },
  { path: '/chat', element: <LoginPortalPage /> },
  { path: '/admin', element: <LoginPortalPage /> },
]);
