# Buy & Build — Web Application Routes Map

## Public Marketplace & Discovery Routes

| Path          | Layout     | Component        | Description & Status                                                                                                                          |
| ------------- | ---------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`           | `AppShell` | `HomePage`       | Homepage & 3-in-1 Discovery Hub. [COMPLETED]                                                                                                  |
| `/materials`  | `AppShell` | `MaterialsPage`  | Construction materials marketplace, category filters, site delivery scheduler, cart, and detail modal. [COMPLETED]                            |
| `/properties` | `AppShell` | `PropertiesPage` | Residential & commercial property discovery for buy/rent with gated contact reveal and detail modal. [COMPLETED]                              |
| `/services`   | `AppShell` | `ServicesPage`   | Local trade professionals directory (architects, contractors, plumbers, electricians) with gated contact reveal and detail modal. [COMPLETED] |
| `/auth`       | `AppShell` | `AuthPage`       | Mobile number & 6-digit OTP verification flow with buyer/seller role selection. [COMPLETED]                                                   |
| `/account`    | `AppShell` | `AccountPage`    | Customer account dashboard, subscription status, and reveal history ledger. [COMPLETED]                                                       |
| `/seller`     | `AppShell` | `SellerPage`     | Seller & service provider hub, KYC verification status, and listing manager. [COMPLETED]                                                      |
| `/admin`      | `AppShell` | `AdminPage`      | Admin operations console, listing moderation, seller KYC verification, locality manager, and audit logs. [COMPLETED]                          |
| `*`           | `AppShell` | `NotFound`       | Accessible 404 error page. [COMPLETED]                                                                                                        |
