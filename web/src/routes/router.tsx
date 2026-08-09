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
import { SupportPage } from '../features/support/SupportPage';
import { AgentIntroPage } from '../features/agent/pages/AgentIntroPage';
import { AgentLoginPage } from '../features/agent/pages/AgentLoginPage';
import { AgentOnboardingPage } from '../features/agent/pages/AgentOnboardingPage';
import { AgentSubmittedPage } from '../features/agent/pages/AgentSubmittedPage';
import { AgentStatusPage } from '../features/agent/pages/AgentStatusPage';
import { AgentWorkspaceGuard } from '../features/agent/components/layout/AgentWorkspaceGuard';
import { AgentDashboardPage } from '../features/agent/pages/AgentDashboardPage';
import { AgentListingsPage } from '../features/agent/pages/AgentListingsPage';
import { AgentPropertyFormPage } from '../features/agent/pages/AgentPropertyFormPage';
import { AgentPropertyPreviewPage } from '../features/agent/pages/AgentPropertyPreviewPage';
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
        path: 'support',
        element: <SupportPage />,
      },
      {
        path: 'help',
        element: <SupportPage />,
      },
      {
        path: 'agent',
        element: <AgentIntroPage />,
      },
      {
        path: 'agent/login',
        element: <AgentLoginPage />,
      },
      {
        path: 'agent/onboarding',
        element: <AgentOnboardingPage />,
      },
      {
        path: 'agent/onboarding/:stepId',
        element: <AgentOnboardingPage />,
      },
      {
        path: 'agent/application-submitted',
        element: <AgentSubmittedPage />,
      },
      {
        path: 'agent/application-status',
        element: <AgentStatusPage />,
      },
      {
        path: 'agent/dashboard',
        element: (
          <AgentWorkspaceGuard>
            <AgentDashboardPage />
          </AgentWorkspaceGuard>
        ),
      },
      {
        path: 'agent/listings',
        element: (
          <AgentWorkspaceGuard>
            <AgentListingsPage />
          </AgentWorkspaceGuard>
        ),
      },
      {
        path: 'agent/listings/new',
        element: (
          <AgentWorkspaceGuard>
            <AgentPropertyFormPage />
          </AgentWorkspaceGuard>
        ),
      },
      {
        path: 'agent/listings/:listingId',
        element: (
          <AgentWorkspaceGuard>
            <AgentPropertyFormPage />
          </AgentWorkspaceGuard>
        ),
      },
      {
        path: 'agent/listings/:listingId/edit',
        element: (
          <AgentWorkspaceGuard>
            <AgentPropertyFormPage />
          </AgentWorkspaceGuard>
        ),
      },
      {
        path: 'agent/listings/:listingId/preview',
        element: (
          <AgentWorkspaceGuard>
            <AgentPropertyPreviewPage />
          </AgentWorkspaceGuard>
        ),
      },
      {
        path: '*',
        element: <NotFound />,
      },
    ],
  },
]);
