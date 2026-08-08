import { createBrowserRouter } from 'react-router';
import { AppShell } from '../app/AppShell';
import { HomePage } from '../features/home/HomePage';
import { MaterialsPage } from '../features/materials/MaterialsPage';
import { PropertiesPage } from '../features/properties/PropertiesPage';
import { ServicesPage } from '../features/services/ServicesPage';
import { AuthPage } from '../features/auth/AuthPage';
import { AccountPage } from '../features/account/AccountPage';
import { SellerPage } from '../features/seller/SellerPage';
import { AdminPage } from '../features/admin/AdminPage';
import { NotFound } from '../app/NotFound';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'materials',
        element: <MaterialsPage />,
      },
      {
        path: 'properties',
        element: <PropertiesPage />,
      },
      {
        path: 'services',
        element: <ServicesPage />,
      },
      {
        path: 'auth',
        element: <AuthPage />,
      },
      {
        path: 'account',
        element: <AccountPage />,
      },
      {
        path: 'seller',
        element: <SellerPage />,
      },
      {
        path: 'admin',
        element: <AdminPage />,
      },
      {
        path: '*',
        element: <NotFound />,
      },
    ],
  },
]);
