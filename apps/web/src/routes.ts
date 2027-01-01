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
  // The browser's own calls to the API, forwarded server-side so the session
  // cookie stays first-party. Vercel did this with a rewrite.
  route('v1/*', 'app/proxy/api-proxy.ts'),

  // The properties section has its own header and footer.
  layout('features/properties/routes/PropertyLayout.tsx', [
    route('properties', 'features/properties/routes/PropertiesPage.tsx'),
    // City and locality pages, generated from live listings. The static `in`
    // segment outranks `:propertySlug`, so a listing code never collides.
    route('properties/in', 'features/properties/routes/PlacesIndexPage.tsx'),
    route('properties/in/:citySlug', 'features/properties/routes/PlacePage.tsx'),
    route('properties/in/:citySlug/:localitySlug', 'features/properties/routes/PlacePage.tsx', {
      id: 'locality-page',
    }),
    // Static, so each outranks `:propertySlug` the same way `in` does.
    route('properties/post', 'features/properties/routes/PostPropertyPage.tsx'),
    route('properties/edit/:listingId', 'features/properties/routes/EditPropertyPage.tsx'),
    route('properties/search', 'features/properties/routes/PropertySearchPage.tsx'),
    route('properties/compare', 'features/properties/routes/ComparePage.tsx'),
    route('properties/tools', 'features/properties/routes/PropertyToolsPage.tsx'),
    route('properties/projects', 'features/properties/routes/ProjectsPage.tsx'),
    route('properties/projects/:projectCode', 'features/properties/routes/ProjectDetailPage.tsx'),
    route('properties/builders', 'features/properties/routes/BuildersPage.tsx'),
    route('properties/builders/:slug', 'features/properties/routes/BuilderPage.tsx'),
    // Buyer requirements. All static segments, so each outranks `:propertySlug`.
    route('properties/requirements/new', 'features/properties/routes/PostRequirementPage.tsx'),
    // Someone's own list and the sellers' board: sign-in first, then each page.
    layout('app/guards/RequireAuthLayout.tsx', { id: 'requirements-auth' }, [
      route('properties/requirements/mine', 'features/properties/routes/MyRequirementsPage.tsx'),
      route('properties/requirements/browse', 'features/properties/routes/BrowseRequirementsPage.tsx'),
      route('properties/requirements/:requirementId/edit', 'features/properties/routes/EditRequirementPage.tsx'),
    ]),
    route('properties/:propertySlug', 'features/properties/routes/PropertyDetailPage.tsx'),
  ]),

  layout('app/layouts/AppShell.tsx', [
    index('app/HomeRoute.tsx'),

    route('materials', 'features/materials/routes/MaterialsPage.tsx'),
    route('materials/category/:categorySlug', 'features/materials/routes/MaterialCategoryPage.tsx'),
    route('materials/list', 'features/materials/routes/EnquiryListPage.tsx'),
    route('materials/sellers/:sellerId', 'features/materials/routes/SellerShopPage.tsx'),
    route('materials/:productId', 'features/materials/routes/MaterialProductDetailPage.tsx'),
    route('checkout', 'features/materials/routes/CheckoutPage.tsx'),

    route('services/list-your-business', 'features/services/routes/ListYourBusinessPage.tsx'),
    route('services/plans', 'features/services/routes/PlansPage.tsx'),
    route('premium', 'features/premium/routes/PremiumPage.tsx'),
    route('services/experts', 'features/services/routes/ExpertsPage.tsx'),
    route('services/experts/:providerCode', 'features/services/routes/ExpertProfilePage.tsx'),
    route('services/become-a-provider', 'features/services/routes/ProviderEnquiryPage.tsx'),
    route('services/become-an-expert', 'features/services/routes/ExpertOnboardingPage.tsx'),
    route('services/:section/:group', 'features/services/routes/ServiceGroupPage.tsx'),
    route('services/:providerCode', 'features/services/routes/ProviderDetailPage.tsx'),
    route('services', 'features/services/routes/ServicesPage.tsx'),

    route('auth', 'features/auth/routes/AuthPage.tsx'),
    route('seller', 'features/seller/routes/SellerPage.tsx'),
    route('support', 'features/support/routes/SupportPage.tsx'),
    route('help', 'features/support/routes/SupportPage.tsx', { id: 'help' }),
    route('privacy', 'features/legal/routes/PrivacyPolicyPage.tsx'),
    // Public on purpose: Google Play requires a web link to request deletion.
    route('delete-account', 'features/legal/routes/DeleteAccountPage.tsx'),
    route('terms', 'features/legal/routes/TermsPage.tsx'),
    route('about', 'features/legal/routes/AboutPage.tsx'),
    route('contact', 'features/legal/routes/ContactPage.tsx'),

    route('agent', 'features/agent/routes/AgentIntroPage.tsx'),
    route('agent/login', 'features/auth/routes/AgentLoginPage.tsx'),
    route('agent/onboarding', 'features/agent/routes/AgentOnboardingPage.tsx'),
    route('agent/onboarding/:stepId', 'features/agent/routes/AgentOnboardingPage.tsx', {
      id: 'agent-onboarding-step',
    }),
    route('agent/application-submitted', 'features/agent/routes/AgentSubmittedPage.tsx'),
    route('agent/application-status', 'features/agent/routes/AgentStatusPage.tsx'),

    // Signed in, any role.
    layout('app/guards/RequireAuthLayout.tsx', [
      route(
        'services/experts/:providerCode/book',
        'features/services/routes/ConsultationBookingPage.tsx',
      ),
      route('services/request', 'features/services/routes/ServiceRequestPage.tsx'),
      route('services/workspace', 'features/services/routes/ServiceWorkspacePage.tsx'),
      // The account dashboard: an overview, and each part at its own address.
      route('account', 'features/account/routes/AccountLayout.tsx', [
        index('features/account/routes/AccountOverviewPage.tsx'),
        route('listings', 'features/account/routes/AccountListingsPage.tsx'),
        route('notifications', 'features/account/routes/AccountNotificationsPage.tsx'),
        route('leads', 'features/account/routes/AccountLeadsPage.tsx'),
        route('activity', 'features/account/routes/AccountActivityPage.tsx'),
        route('saved', 'features/account/routes/AccountSavedPage.tsx'),
        route('searches', 'features/account/routes/AccountSearchesPage.tsx'),
        route('contacts', 'features/account/routes/AccountContactsPage.tsx'),
        route('interests', 'features/account/routes/AccountInterestsPage.tsx'),
        route('business', 'features/account/routes/AccountBusinessPage.tsx'),
        route('orders', 'features/account/routes/AccountOrdersPage.tsx'),
        route('profile', 'features/account/routes/AccountProfilePage.tsx'),
      ]),
      // The page is a seller's own shop, and the endpoints behind it refuse
      // anybody without an approved application.
      route('seller/materials', 'features/seller/routes/SellerMaterialsPage.tsx'),
      route('seller/orders', 'features/seller/routes/SellerOrdersPage.tsx'),
      route('seller/earnings', 'features/seller/routes/SellerEarningsPage.tsx'),
      route('seller/enquiries', 'features/seller/routes/SellerEnquiriesPage.tsx'),
    ]),

    // Operations staff only. Kept in its own layout so the console's code
    // never reaches an anonymous marketplace visitor.
    layout('app/guards/RequireAdminLayout.tsx', [
      route('admin', 'app/admin/AdminConsoleRoute.tsx'),
      route('admin/services', 'features/services/routes/AdminServicesPage.tsx'),
      // Its address once the console has its own host (shared/lib/admin-host.ts).
      route('service-operations', 'features/services/routes/AdminServicesPage.tsx', {
        id: 'service-operations',
      }),
    ]),

    // Identity checks only: the verification team, and admins.
    layout('app/guards/RequireVerifierLayout.tsx', [
      route('verify', 'app/verify/VerifyPage.tsx'),
    ]),

    // Approved referral agents, checked against the agents table.
    layout('features/agent/components/layout/AgentWorkspaceLayout.tsx', [
      route('agent/dashboard', 'features/agent/routes/AgentDashboardPage.tsx'),
      route('agent/earnings', 'features/agent/routes/AgentEarningsPage.tsx'),
      route('agent/listings', 'features/agent/routes/AgentListingsPage.tsx'),
      route('agent/projects', 'features/agent/routes/AgentProjectsPage.tsx'),
      route('agent/projects/new', 'features/agent/routes/AgentProjectFormPage.tsx'),
      route('agent/projects/:projectId', 'features/agent/routes/AgentProjectFormPage.tsx', {
        id: 'agent-project-edit',
      }),
      // The shared post form does the posting; these only send an agent to it.
      route('agent/listings/new', 'features/agent/routes/AgentListingRedirect.tsx'),
      route('agent/listings/:listingId', 'features/agent/routes/AgentListingRedirect.tsx', {
        id: 'agent-listing',
      }),
      route('agent/listings/:listingId/edit', 'features/agent/routes/AgentListingRedirect.tsx', {
        id: 'agent-listing-edit',
      }),
    ]),

    // Dev-only role switcher. Absent from production builds.
    ...(process.env.NODE_ENV === 'production'
      ? []
      : [route('dev-login', 'features/dev/routes/DevLoginPage.tsx')]),

    // Addressable error screens: /error/500, /error/server-busy, /error/offline.
    route('error/:slug', 'app/errors/ErrorPage.tsx'),
    route('*', 'app/errors/not-found.ts'),
  ]),
] satisfies RouteConfig;
