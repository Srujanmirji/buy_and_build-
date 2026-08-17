# Buy & Build — Roadmap & Tasks

## Task Status Summary

- [x] **TASK 01 / F01: Frontend Foundation** — Project setup, pnpm workspace, Turborepo, Vite React 19 app, Tailwind CSS, router, error boundary, testing, documentation, and design inventory.
- [x] **TASK 02 / F02: Design Tokens & Reusable UI Primitives** — Extended Tailwind tokens (`industrial_integrity_1/DESIGN.md`), component primitives (`Button`, `Input`, `Badge`, `Card`, `Tabs`, `Modal`, `Skeleton`, `EmptyState`, `ContactPanel`), subpath exports, and test suite.
- [x] **TASK 03 / F03: Public Application Shell & Responsive Navigation** — Master layout shell (`AppShell`), desktop header (`Header`), mobile header (`MobileHeader`), mobile bottom navigation (`BottomNav`), footer (`Footer`), accessibility skip link (`SkipLink`), and responsive navigation test suite.
- [x] **TASK 04 / F04: Homepage & Discovery Hub** — Hero section (`HeroSection`), 3-in-1 marketplace pillars (`CategoryDiscovery`), featured discovery section (`FeaturedDiscovery`), 3-step workflow (`HowItWorks`), premium membership banner (`PremiumBanner`), integer paise formatters (`formatINR`), static Hubballi–Dharwad discovery data, and test suite.
- [x] **TASK 05 / F05: Feature Routes** — Implemented `/materials` (Materials Marketplace), `/properties` (Property Discovery), `/services` (Local Services Directory), `/auth` (Phone + OTP Authentication), `/account` (Buyer Account), and `/seller` (Seller & Provider Portal) with URL parameter state synchronization, 4 list states, contact gating, and test suite.
- [x] **TASK 06 / F06: Admin Moderation Portal & Detail Modal Experiences** — Implemented `/admin` (Admin Operations Portal, KPI Metrics, Listing Moderation Queue, Masked Aadhaar Seller KYC Review, Locality Manager, Platform Audit Logs) and Item Detail Modals (`MaterialDetailModal`, `PropertyDetailModal`, `ServiceDetailModal`) with URL parameter tab synchronization and test suite.

## Since TASK 06 — backend integration

The frontend tasks above were all completed against fixtures and localStorage.
These record the work of making them real.

- [x] **Checkout flow** — cart survives navigation, delivery details, GST and delivery breakdown, order reference. No payment is taken.
- [x] **Error pages** — 404, 500, server busy, unreachable, maintenance, offline, 403, 401, each addressable at `/error/...`, plus a route error boundary.
- [x] **Sign-in rebuilt** — phone OTP only. The email, Quick Demo, Google and WhatsApp paths all signed fixture users straight in without an OTP and are gone.
- [x] **Database live** — Drizzle schema applied to Railway Postgres, 19,586 pincodes loaded.
- [x] **Onboarding persists** — answers save server-side, so a returning user is no longer asked again.
- [x] **Referral money server-side** — balances, withdrawals and admin controls. An agent can no longer edit their own balance.
- [x] **Listings and moderation** — submit, admin queue, approve/reject, and the ₹400 award firing on approval.

### Still on localStorage

- [ ] Agent property form and listings page — the API accepts submissions, the UI does not use it yet
- [ ] Agent applications (KYC)
- [ ] Orders — checkout confirms locally; nothing reaches a server
- [ ] Properties and services pages read filters from React state, not the URL, so results are not shareable or crawlable

### Blocked on the client, not on code

- [ ] Registered business address and grievance officer name — legally required, live as placeholders
- [ ] Razorpay merchant KYC — multi-week lead time
- [ ] DLT sender registration — required before OTP SMS can go live
- [ ] Subscription pricing, to sanity-check the referral economics
