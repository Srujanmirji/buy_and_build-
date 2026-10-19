import { type RouteConfig, index, layout, route } from '@react-router/dev/routes';

/**
 * The route table. What `routes/router.tsx` held, as configuration the
 * framework can also render on the server.
 *
 * Three guard layouts replace the per-route `<RequireAuth>` and
 * `<AgentWorkspaceGuard>` wrappers. They gate on a session that lives in the
 * browser, so they render nothing until hydration — see RequireAuthLayout.
 */
export default [
  // Resource routes: a file each, outside the shell, no page around them.
  route('robots.txt', 'seo/robots.ts'),
  route('sitemap.xml', 'seo/sitemap.ts'),

  // The properties section has its own header and footer.
  layout('features/properties/PropertyLayout.tsx', [
    route('properties', 'features/properties/PropertiesPage.tsx'),
    // City and locality pages, generated from live listings. The static `in`
    // segment outranks `:propertySlug`, so a listing code never collides.
    route('properties/in', 'features/properties/PlacesIndexPage.tsx'),
    route('properties/in/:citySlug', 'features/properties/PlacePage.tsx'),
    route('properties/in/:citySlug/:localitySlug', 'features/properties/PlacePage.tsx', {
      id: 'locality-page',
    }),
    route('properties/:propertySlug', 'features/properties/PropertyDetailPage.tsx'),
  ]),

  layout('app/AppShell.tsx', [
    index('features/home/HomePage.tsx'),

    route('materials', 'features/materials/MaterialsPage.tsx'),
    route('materials/:productId', 'features/materials/MaterialProductDetailPage.tsx'),
    route('checkout', 'features/materials/CheckoutPage.tsx'),

    route('services/list-your-business', 'features/services/ListYourBusinessPage.tsx'),
    route('services/:providerCode', 'features/services/ProviderDetailPage.tsx'),
    route('services', 'features/services/ServicesPage.tsx'),

    route('auth', 'features/auth/AuthPage.tsx'),
    route('seller', 'features/seller/SellerPage.tsx'),
    route('support', 'features/support/SupportPage.tsx'),
    route('help', 'features/support/SupportPage.tsx', { id: 'help' }),
    route('privacy', 'features/legal/PrivacyPolicyPage.tsx'),
    route('terms', 'features/legal/TermsPage.tsx'),
    route('about', 'features/legal/AboutPage.tsx'),
    route('contact', 'features/legal/ContactPage.tsx'),

    route('agent', 'features/agent/pages/AgentIntroPage.tsx'),
    route('agent/login', 'features/agent/pages/AgentLoginPage.tsx'),
    route('agent/onboarding', 'features/agent/pages/AgentOnboardingPage.tsx'),
    route('agent/onboarding/:stepId', 'features/agent/pages/AgentOnboardingPage.tsx', {
      id: 'agent-onboarding-step',
    }),
    route('agent/application-submitted', 'features/agent/pages/AgentSubmittedPage.tsx'),
    route('agent/application-status', 'features/agent/pages/AgentStatusPage.tsx'),

    // Signed in, any role.
    layout('app/RequireAuthLayout.tsx', [
      route('account', 'features/account/AccountPage.tsx'),
      // The page is a seller's own shop, and the endpoints behind it refuse
      // anybody without an approved application.
      route('seller/materials', 'features/seller/SellerMaterialsPage.tsx'),
    ]),

    // Operations staff only. Kept in its own layout so the console's code
    // never reaches an anonymous marketplace visitor.
    layout('app/RequireAdminLayout.tsx', [route('admin', 'features/admin/AdminPage.tsx')]),

    // Approved referral agents, checked against the agents table.
    layout('features/agent/components/layout/AgentWorkspaceLayout.tsx', [
      route('agent/dashboard', 'features/agent/pages/AgentDashboardPage.tsx'),
      route('agent/earnings', 'features/agent/pages/AgentEarningsPage.tsx'),
      route('agent/listings', 'features/agent/pages/AgentListingsPage.tsx'),
      route('agent/listings/new', 'features/agent/pages/AgentPropertyFormPage.tsx'),
      route('agent/listings/:listingId', 'features/agent/pages/AgentPropertyFormPage.tsx', {
        id: 'agent-listing',
      }),
      route('agent/listings/:listingId/edit', 'features/agent/pages/AgentPropertyFormPage.tsx', {
        id: 'agent-listing-edit',
      }),
      route(
        'agent/listings/:listingId/preview',
        'features/agent/pages/AgentPropertyPreviewPage.tsx',
      ),
    ]),

    // Dev-only role switcher. Absent from production builds.
    ...(process.env.NODE_ENV === 'production'
      ? []
      : [route('dev-login', 'features/dev/DevLoginPage.tsx')]),

    // Addressable error screens: /error/500, /error/server-busy, /error/offline.
    route('error/:slug', 'app/ErrorPage.tsx'),
    route('*', 'app/not-found.ts'),
  ]),
] satisfies RouteConfig;
