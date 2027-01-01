/**
 * The pages that are someone's own, by route id (src/routes.ts; a route with no
 * id of its own is named by its file). A layout covers every page inside it, so
 * a page added behind a guard needs nothing here.
 *
 * Not here, because people should find them: the seller hub, the agent centre
 * and "list your business".
 */
export const PRIVATE_ROUTES: ReadonlySet<string> = new Set([
  'app/guards/RequireAuthLayout',
  'requirements-auth',
  'app/guards/RequireAdminLayout',
  'app/guards/RequireVerifierLayout',
  'features/agent/components/layout/AgentWorkspaceLayout',
  'features/auth/routes/AuthPage',
  'features/auth/routes/AgentLoginPage',
  'features/materials/routes/CheckoutPage',
  'features/materials/routes/EnquiryListPage',
  'features/agent/routes/AgentOnboardingPage',
  'agent-onboarding-step',
  'features/agent/routes/AgentSubmittedPage',
  'features/agent/routes/AgentStatusPage',
  'features/dev/routes/DevLoginPage',
  'app/errors/ErrorPage',
]);

/** Whether a rendered page is one of them, from the routes its address matched. */
export function isPrivatePage(matches: readonly { route: { id: string } }[]): boolean {
  return matches.some(({ route }) => PRIVATE_ROUTES.has(route.id));
}
