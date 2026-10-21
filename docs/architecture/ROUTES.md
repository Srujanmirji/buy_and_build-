# Buy & Build — Web Application Routes Map

All routes render inside the `AppShell` layout, which provides the skip link, headers,
footer, bottom navigation, and the `Suspense` boundary that lazy routes resolve into.

## Public Marketplace & Discovery

| Path          | Component        | Loading | Description & Status                                                                                                         |
| ------------- | ---------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `/`           | `HomePage`       | eager   | Homepage & 3-in-1 Discovery Hub. [COMPLETED]                                                                                 |
| `/materials`  | `MaterialsPage`  | eager   | Construction materials marketplace, category filters, site delivery scheduler, cart, and detail modal. [COMPLETED]           |
| `/properties` | `PropertiesPage` | eager   | Residential & commercial property discovery for buy/rent with gated contact reveal and detail modal. [COMPLETED]             |
| `/services`   | `ServicesPage`   | eager   | Local trade professionals directory (architects, contractors, plumbers, electricians) with gated contact reveal. [COMPLETED] |

## Accounts & Portals

| Path       | Component     | Loading | Description & Status                                                                                                 |
| ---------- | ------------- | ------- | -------------------------------------------------------------------------------------------------------------------- |
| `/auth`    | `AuthPage`    | eager   | Mobile number & 6-digit OTP verification flow with buyer/seller role selection. [COMPLETED]                          |
| `/account` | `AccountPage` | eager   | Customer account dashboard, subscription status, and reveal history ledger. [COMPLETED]                              |
| `/seller`  | `SellerPage`  | eager   | Seller & service provider hub, KYC verification status, and listing manager. [COMPLETED]                             |
| `/admin`   | `AdminPage`   | eager   | Admin operations console, listing moderation, seller KYC verification, locality manager, and audit logs. [COMPLETED] |

## Real Estate Agent Centre

All agent routes are code-split. Workspace routes are wrapped in `AgentWorkspaceGuard`,
which redirects unapproved applications back to the application status screen.

| Path                                 | Component                  | Description & Status                                                  |
| ------------------------------------ | -------------------------- | --------------------------------------------------------------------- |
| `/agent`                             | `AgentIntroPage`           | Agent network landing and entry point. [COMPLETED]                    |
| `/agent/login`                       | `AgentLoginPage`           | Existing agent sign-in. [COMPLETED]                                   |
| `/agent/onboarding`                  | `AgentOnboardingPage`      | 9-step agent onboarding wizard. [COMPLETED]                           |
| `/agent/onboarding/:stepId`          | `AgentOnboardingPage`      | Deep link into a specific onboarding step. [COMPLETED]                |
| `/agent/application-submitted`       | `AgentSubmittedPage`       | Post-submission confirmation. [COMPLETED]                             |
| `/agent/application-status`          | `AgentStatusPage`          | Verification status tracker. [COMPLETED]                              |
| `/agent/dashboard`                   | `AgentDashboardPage`       | Agent workspace overview. **Guarded.** [COMPLETED]                    |
| `/agent/listings`                    | `AgentListingsPage`        | Property listing manager. **Guarded.** [COMPLETED]                    |
| `/agent/listings/new`                | `AgentPropertyFormPage`    | Create a property listing. **Guarded.** [COMPLETED]                   |
| `/agent/listings/:listingId`         | `AgentPropertyFormPage`    | View a property listing. **Guarded.** [COMPLETED]                     |
| `/agent/listings/:listingId/edit`    | `AgentPropertyFormPage`    | Edit a property listing. **Guarded.** [COMPLETED]                     |
| `/agent/listings/:listingId/preview` | `AgentPropertyPreviewPage` | Public preview — private documents withheld. **Guarded.** [COMPLETED] |

## Support, Legal & Company

| Path       | Component           | Loading | Description & Status                                                                                   |
| ---------- | ------------------- | ------- | ------------------------------------------------------------------------------------------------------ |
| `/support` | `SupportPage`       | lazy    | Support & Help Centre with FAQ articles. [COMPLETED]                                                   |
| `/help`    | `SupportPage`       | lazy    | Alias of `/support`. [COMPLETED]                                                                       |
| `/privacy` | `PrivacyPolicyPage` | lazy    | Privacy Policy — DPDP Act aligned, covers Aadhaar/PAN handling, contact reveal, retention. [COMPLETED] |
| `/terms`   | `TermsPage`         | lazy    | Terms of Service — intermediary role, listing rules, liability, governing law. [COMPLETED]             |
| `/about`   | `AboutPage`         | lazy    | Company overview, the three marketplace pillars, and platform principles. [COMPLETED]                  |
| `/contact` | `ContactPage`       | lazy    | Contact channels, grievance officer, and a validated enquiry form. [COMPLETED]                         |

## Fallback

| Path | Component  | Description & Status                   |
| ---- | ---------- | -------------------------------------- |
| `*`  | `NotFound` | Accessible 404 error page. [COMPLETED] |

## Notes

- `/privacy` and `/terms` are linked from the persistent footer bar and from the consent
  checkboxes in agent onboarding. Do not repoint these at `/account` — a regression test
  in `src/test/legal-pages.test.tsx` guards against it.
- The legal documents carry `[REGISTERED ADDRESS]` and `[GRIEVANCE OFFICER NAME]`
  placeholders in `src/features/legal/legalContent.ts` that must be completed before
  production launch.
