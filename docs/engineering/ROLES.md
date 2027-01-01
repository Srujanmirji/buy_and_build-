# Roles

What each role may read and change. The API decides; the website only chooses what to show.

Source: `apps/api/src/modules/identity/staff-roles.ts`, `identity.service.ts`, the `*.routes.ts` files under `apps/api/src/modules/`, and `packages/contracts/openapi.yaml`, which describes each request and answer field by field. Change this page with them.

## Staff roles

`head_admin`, `finance`, `moderator`, `verifier`, `catalogue_ops` and `support`. One account may hold several.

- `head_admin` may do everything in the staff tables below, so it is not repeated in them.
- An account has `head_admin` if it holds that staff role, has the account role `admin`, or its number is in `HEAD_ADMIN_PHONES`. An account with the account role `verifier` has the `verifier` staff role.
- Staff rights last 12 hours from sign-in.
- "Recent sign-in" means a sign-in code entered in the last 30 minutes.

### People and access

| What                                          | Read                                     | Change                          |
| --------------------------------------------- | ---------------------------------------- | ------------------------------- |
| Overview counts                               | any staff role; money figures: `finance` | -                               |
| User list, with phone numbers                 | `moderator`, `support`, `catalogue_ops`  | -                               |
| Block or unblock an account that is not staff | -                                        | `moderator`, `support`          |
| Disable or enable an account                  | -                                        | `head_admin`, recent sign-in    |
| Staff roles                                   | -                                        | `head_admin`, recent sign-in    |
| Verifier role                                 | -                                        | `head_admin`, recent sign-in    |
| Driver role                                   | -                                        | `catalogue_ops`, recent sign-in |
| Audit log                                     | `head_admin`                             | -                               |

### Listings, projects and reports

| What                                          | Read                   | Change               |
| --------------------------------------------- | ---------------------- | -------------------- |
| Listing search                                | `moderator`, `support` | -                    |
| Listing and project review queues             | `moderator`            | `moderator`          |
| Listing documents and verified mark           | `moderator`            | `moderator`          |
| Builder verified and project RERA marks       | -                      | `moderator`          |
| Reports on listings, pages and other subjects | `moderator`, `support` | `moderator`          |
| Buyer requirements                            | `moderator`            | `moderator` (remove) |

### Applications and checks

| What                                    | Read                    | Change                             |
| --------------------------------------- | ----------------------- | ---------------------------------- |
| KYC queue                               | `verifier`              | -                                  |
| Seller applications and their documents | `verifier`              | `verifier` (decide)                |
| Agent applications and their documents  | `verifier`              | `verifier` (decide, RERA verified) |
| Approved agents and their designation   | `moderator`             | `moderator`                        |
| Service businesses list                 | `verifier`, `moderator` | `moderator` (publish or pause)     |
| Service business evidence               | `verifier`              | `verifier`                         |

A reviewer other than `head_admin` does not decide their own application.

### Catalogue, shops and services

| What                                        | Read                                                                               | Change                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Categories, subcategories, brands, products | `catalogue_ops`, `finance`                                                         | `catalogue_ops`                                                  |
| Bulk product tools                          | `catalogue_ops`                                                                    | `catalogue_ops`                                                  |
| Product groups, suggestions, delivery areas | `catalogue_ops`                                                                    | `catalogue_ops`                                                  |
| Ads                                         | `catalogue_ops`                                                                    | `catalogue_ops`                                                  |
| Seller list                                 | `finance`, `moderator`, `catalogue_ops`; owner phone: `moderator`, `catalogue_ops` | -                                                                |
| Suspend or reactivate a seller              | -                                                                                  | `moderator`, `catalogue_ops`                                     |
| Seller commission                           | -                                                                                  | `head_admin`, recent sign-in                                     |
| Deliveries                                  | `catalogue_ops`, `support`                                                         | -                                                                |
| Service requests and jobs                   | `catalogue_ops`, `support`                                                         | `support`: resolve a disputed job, or cancel one not yet started |
| Service catalogue                           | `catalogue_ops`, `support`                                                         | `catalogue_ops`                                                  |
| Provider enquiries                          | `catalogue_ops`                                                                    | `catalogue_ops`                                                  |

### Money and support

| What                                                    | Read                                               | Change                       |
| ------------------------------------------------------- | -------------------------------------------------- | ---------------------------- |
| Ledger                                                  | `finance`, `support`                               | -                            |
| Unapplied payments                                      | `finance`                                          | `finance`, recent sign-in    |
| Order refunds                                           | -                                                  | `finance`, recent sign-in    |
| Payouts                                                 | `finance`                                          | `finance`, recent sign-in    |
| Payout settings                                         | `finance`                                          | `head_admin`, recent sign-in |
| Referral overview and withdrawals                       | `finance` (a withdrawal's account: recent sign-in) | `finance`, recent sign-in    |
| Block a referral agent's redemption                     | -                                                  | `finance`, recent sign-in    |
| Remove or reinstate a referral agent; referral settings | -                                                  | `head_admin`, recent sign-in |
| Revenue sheets and their export                         | `finance`                                          | -                            |
| Premium plan settings                                   | `head_admin`                                       | `head_admin`, recent sign-in |
| Online ordering, open or closed                         | `head_admin`                                       | `head_admin`, recent sign-in |
| Memberships                                             | `support`                                          | -                            |
| Support tickets                                         | `support`                                          | `support` (reply)            |

## Signed-in people

Account roles are `buyer`, `agent`, `admin`, `driver` and `verifier`. Every signed-in person reads and changes their own records. The rows below also depend on an approval or on a part in the record.

| Who                                                                    | May read and change                                                                    |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Approved seller, not suspended                                         | their shop: products, delivery areas, orders, offers, enquiries and statement          |
| Approved builder or developer representative                           | their builder profile and projects                                                     |
| Approved agent, or owner with a published listing our team has checked | the buyer requirements board, and their responses                                      |
| `driver` account, or `head_admin`                                      | open deliveries and the ones they carry                                                |
| Customer and invited providers on a service request                    | that request, its quotes, messages and files; the customer adds files while it is open |
| Owner of a service business                                            | its profile, portfolio, offerings and evidence                                         |

`support` also reads the files on a service request.

Contact numbers follow the three states in `AGENTS.md` (locked, unlocked, public), whatever the role.

## Visitors

Published listings, projects, products, shops, service businesses and reference data such as places and categories are read without signing in. A visitor may also send a support ticket or a provider enquiry, and report a browser error. The full list is `PUBLIC` in `apps/api/src/modules/route-access.integration.test.ts`.
