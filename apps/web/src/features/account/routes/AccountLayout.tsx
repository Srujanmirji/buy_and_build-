import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { MarketplaceIcon, type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';
import { fetchMyOrders } from '../../../shared/api/orders.api';
import { useHasOrders } from '../../../shared/hooks/use-has-orders';
import { useMaterialsOrdering } from '../../../shared/hooks/use-materials-ordering';
import { useIsApprovedSeller } from '../../../shared/hooks/use-is-approved-seller';
import { signOut, useSession } from '../../../shared/stores/session.store';
import { useUnreadNotifications } from '../../../shared/stores/unread-notifications.store';

const SECTIONS: ReadonlyArray<{ to: string; label: string; icon: MarketplaceIconName; end?: boolean }> = [
  { to: '/account', label: 'Overview', icon: 'grid', end: true },
  { to: '/account/notifications', label: 'Notifications', icon: 'mail' },
  { to: '/account/listings', label: 'My listings', icon: 'home' },
  { to: '/account/leads', label: 'Leads', icon: 'phone' },
  { to: '/account/activity', label: 'My activity', icon: 'clock' },
  { to: '/account/saved', label: 'Saved', icon: 'heart' },
  { to: '/account/searches', label: 'Searches', icon: 'search' },
  { to: '/properties/requirements/mine', label: 'My requirements', icon: 'message' },
  { to: '/account/contacts', label: 'Contacts', icon: 'users' },
  { to: '/account/interests', label: 'My interests', icon: 'star' },
  { to: '/account/business', label: 'My business', icon: 'briefcase' },
  { to: '/account/orders', label: 'Orders', icon: 'truck' },
  { to: '/services/workspace', label: 'Services & jobs', icon: 'tool' },
  { to: '/account/profile', label: 'Profile', icon: 'user' },
];

const hasBoughtBefore = () => fetchMyOrders().then((orders) => orders.length > 0);

/** For approved sellers only: their products, prices, stock and enquiries. */
const MY_SHOP: (typeof SECTIONS)[number] = { to: '/seller/materials', label: 'My shop', icon: 'box' };

/**
 * The account, as a dashboard: an overview first, and each part of it at its
 * own address so a link or a notification can land on exactly that part.
 *
 * It used to be one page stacking everything — leads, saved, listings, the
 * profile form, orders, the plan — so finding any one thing meant scrolling
 * past the rest. Sign out stays in the header, where it can be found.
 */
export function AccountLayout() {
  const session = useSession();
  const navigate = useNavigate();
  const name = session?.user.name?.trim();
  const unread = useUnreadNotifications();
  const hasShop = useIsApprovedSeller();
  const canOrder = useMaterialsOrdering();
  const hasOrders = useHasOrders(hasBoughtBefore, canOrder);
  // Never taken away under a buyer who is on that page.
  const isOnOrders = useLocation().pathname === '/account/orders';
  // Right after Overview: it is what a shop owner signs in for.
  const sections = [...SECTIONS.slice(0, 1), ...(hasShop ? [MY_SHOP] : []), ...SECTIONS.slice(1)].filter(
    (section) => canOrder || hasOrders || isOnOrders || section.to !== '/account/orders',
  );

  return (
    <div className="py-8 px-4 md:px-8 max-w-container-max mx-auto">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading font-extrabold text-3xl text-on-surface">My Account</h1>
          {name ? <p className="text-sm text-on-surface-variant mt-1">Hello, {name}.</p> : null}
        </div>
        <button
          type="button"
          onClick={() => {
            void signOut().then(() => navigate('/'));
          }}
          title="Signs you out on this device"
          className="min-h-[44px] shrink-0 rounded-xl border border-rose-200 px-4 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-50 cursor-pointer"
        >
          Sign out
        </button>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start">
        <nav aria-label="Account" className="-mx-4 px-4 overflow-x-auto lg:mx-0 lg:px-0 lg:overflow-visible lg:sticky lg:top-24">
          <ul className="flex gap-2 pb-1 lg:flex-col lg:gap-1 lg:pb-0">
            {sections.map((section) => (
              <li key={section.to} className="shrink-0">
                <NavLink
                  to={section.to}
                  end={section.end}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 text-sm font-bold no-underline transition-colors ${
                      isActive
                        ? 'bg-primary text-white'
                        : 'text-on-surface hover:bg-surface-container-low border border-outline-variant lg:border-transparent'
                    }`
                  }
                >
                  <MarketplaceIcon name={section.icon} className="h-4 w-4" />
                  {section.label}
                  {section.to === '/account/notifications' && unread ? (
                    <span className="relative ml-auto rounded-full bg-amber-400 px-2 py-0.5 text-xs font-black text-brand-ink">
                      <span className="sr-only">, </span>
                      {unread}
                      <span className="sr-only"> unread</span>
                    </span>
                  ) : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-8">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AccountLayout;
