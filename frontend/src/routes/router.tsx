import { lazy } from 'react';
import { createBrowserRouter } from 'react-router';
import { AppShell } from '../app/AppShell';
import { HomePage } from '../features/home/HomePage';
import { MaterialsPage } from '../features/materials/MaterialsPage';
import { PropertiesPage } from '../features/properties/PropertiesPage';
import { ServicesPage } from '../features/services/ServicesPage';
import { AuthPage } from '../features/auth/AuthPage';
import { AgentWorkspaceGuard } from '../features/agent/components/layout/AgentWorkspaceGuard';
// Static import: the DEV guard below is compiled to `false` in production, so
// the route drops out and this module is tree-shaken away entirely.
import { DevLoginPage } from '../features/dev/DevLoginPage';
import { RequireAuth } from '../app/RequireAuth';
import { NotFound } from '../app/NotFound';
import { ErrorPage } from '../app/ErrorPage';
import { RouteErrorBoundary } from '../app/RouteErrorBoundary';

// Routes below are code-split: the agent portal, support centre, and legal
// pages are large but reached by a small fraction of visitors, so keeping them
// out of the initial bundle speeds up the marketplace entry points.
// `AppShell` renders the Suspense boundary these resolve into.
// The admin console in particular must stay lazy: it is the operations
// surface (KYC queue, ledger, audit log) and there is no reason for its code
// to reach an anonymous marketplace visitor at all.
const AdminPage = lazy(() =>
  import('../features/admin/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const AccountPage = lazy(() =>
  import('../features/account/AccountPage').then((m) => ({ default: m.AccountPage })),
);
const SellerPage = lazy(() =>
  import('../features/seller/SellerPage').then((m) => ({ default: m.SellerPage })),
);
const SellerMaterialsPage = lazy(() =>
  import('../features/seller/SellerMaterialsPage').then((m) => ({
    default: m.SellerMaterialsPage,
  })),
);
const SupportPage = lazy(() =>
  import('../features/support/SupportPage').then((m) => ({ default: m.SupportPage })),
);
const PrivacyPolicyPage = lazy(() =>
  import('../features/legal/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })),
);
const TermsPage = lazy(() =>
  import('../features/legal/TermsPage').then((m) => ({ default: m.TermsPage })),
);
const AboutPage = lazy(() =>
  import('../features/legal/AboutPage').then((m) => ({ default: m.AboutPage })),
);
const ContactPage = lazy(() =>
  import('../features/legal/ContactPage').then((m) => ({ default: m.ContactPage })),
);
const PropertyDetailPage = lazy(() =>
  import('../features/properties/PropertyDetailPage').then((m) => ({
    default: m.PropertyDetailPage,
  })),
);
const ListYourBusinessPage = lazy(() =>
  import('../features/services/ListYourBusinessPage').then((m) => ({
    default: m.ListYourBusinessPage,
  })),
);
const ProviderDetailPage = lazy(() =>
  import('../features/services/ProviderDetailPage').then((m) => ({
    default: m.ProviderDetailPage,
  })),
);
const MaterialProductDetailPage = lazy(() =>
  import('../features/materials/MaterialProductDetailPage').then((m) => ({
    default: m.MaterialProductDetailPage,
  })),
);
const CheckoutPage = lazy(() =>
  import('../features/materials/CheckoutPage').then((m) => ({ default: m.CheckoutPage })),
);

const AgentIntroPage = lazy(() =>
  import('../features/agent/pages/AgentIntroPage').then((m) => ({ default: m.AgentIntroPage })),
);
const AgentLoginPage = lazy(() =>
  import('../features/agent/pages/AgentLoginPage').then((m) => ({ default: m.AgentLoginPage })),
);
const AgentOnboardingPage = lazy(() =>
  import('../features/agent/pages/AgentOnboardingPage').then((m) => ({
    default: m.AgentOnboardingPage,
  })),
);
const AgentSubmittedPage = lazy(() =>
  import('../features/agent/pages/AgentSubmittedPage').then((m) => ({
    default: m.AgentSubmittedPage,
  })),
);
const AgentStatusPage = lazy(() =>
  import('../features/agent/pages/AgentStatusPage').then((m) => ({ default: m.AgentStatusPage })),
);
const AgentEarningsPage = lazy(() =>
  import('../features/agent/pages/AgentEarningsPage').then((m) => ({
    default: m.AgentEarningsPage,
  })),
);
const AgentDashboardPage = lazy(() =>
  import('../features/agent/pages/AgentDashboardPage').then((m) => ({
    default: m.AgentDashboardPage,
  })),
);
const AgentListingsPage = lazy(() =>
  import('../features/agent/pages/AgentListingsPage').then((m) => ({
    default: m.AgentListingsPage,
  })),
);
const AgentPropertyFormPage = lazy(() =>
  import('../features/agent/pages/AgentPropertyFormPage').then((m) => ({
    default: m.AgentPropertyFormPage,
  })),
);
const AgentPropertyPreviewPage = lazy(() =>
  import('../features/agent/pages/AgentPropertyPreviewPage').then((m) => ({
    default: m.AgentPropertyPreviewPage,
  })),
);

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    // Anything thrown while a route renders, loads or acts lands here. Without
    // it React Router shows its own developer screen, stack trace and all.
    errorElement: <RouteErrorBoundary />,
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
        path: 'materials/:productId',
        element: <MaterialProductDetailPage />,
      },
      {
        path: 'checkout',
        element: <CheckoutPage />,
      },
      {
        path: 'properties',
        element: <PropertiesPage />,
      },
      {
        path: 'properties/:propertySlug',
        element: <PropertyDetailPage />,
      },
      {
        path: 'services/list-your-business',
        element: <ListYourBusinessPage />,
      },
      {
        path: 'services/:providerCode',
        element: <ProviderDetailPage />,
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
        element: (
          <RequireAuth>
            <AccountPage />
          </RequireAuth>
        ),
      },
      {
        path: 'seller',
        element: <SellerPage />,
      },
      {
        // Behind RequireAuth: the page is a seller's own shop, and the
        // endpoints behind it refuse anybody without an approved application.
        path: 'seller/materials',
        element: (
          <RequireAuth>
            <SellerMaterialsPage />
          </RequireAuth>
        ),
      },
      {
        path: 'admin',
        element: (
          <RequireAuth role="admin">
            <AdminPage />
          </RequireAuth>
        ),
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
        path: 'privacy',
        element: <PrivacyPolicyPage />,
      },
      {
        path: 'terms',
        element: <TermsPage />,
      },
      {
        path: 'about',
        element: <AboutPage />,
      },
      {
        path: 'contact',
        element: <ContactPage />,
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
        path: 'agent/earnings',
        element: (
          <AgentWorkspaceGuard>
            <AgentEarningsPage />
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
      // Dev-only role switcher. Absent from production builds.
      ...(import.meta.env.DEV
        ? [{ path: 'dev-login', element: <DevLoginPage /> }]
        : []),
      // Addressable error screens: /error/500, /error/server-busy, /error/offline.
      {
        path: 'error/:slug',
        element: <ErrorPage />,
      },
      {
        path: '*',
        element: <NotFound />,
      },
    ],
  },
]);
