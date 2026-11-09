import { Link } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { MarketplaceIcon, type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';
import { RecentlyViewed } from '../components/RecentlyViewed';

export const meta = () => [{ title: 'My activity — Buy N Build' }];

const ELSEWHERE: ReadonlyArray<{ to: string; label: string; note: string; icon: MarketplaceIconName }> = [
  { to: '/account/saved', label: 'Saved properties', note: 'Listings you shortlisted, on every device.', icon: 'heart' },
  { to: '/account/searches', label: 'Saved searches', note: 'Searches you saved, and their alerts.', icon: 'search' },
  { to: '/account/contacts', label: 'Numbers you revealed', note: 'Owners and agents you can call back.', icon: 'users' },
];

/** What this person has looked at and kept, in one place. */
export function AccountActivityPage() {
  return (
    <>
      <RecentlyViewed />
      <section aria-labelledby="activity-elsewhere" className="space-y-3">
        <h2 id="activity-elsewhere" className="font-heading font-black text-lg text-on-surface">
          Also yours
        </h2>
        <ul className="grid gap-2 sm:grid-cols-3">
          {ELSEWHERE.map((item) => (
            <li key={item.to}>
              <Link
                to={item.to}
                className="block h-full rounded-2xl no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
              >
                <Card padding="sm" className="h-full space-y-1 hover:bg-surface-container-low">
                  <span className="flex items-center gap-2 text-sm font-bold text-on-surface">
                    <MarketplaceIcon name={item.icon} className="h-4 w-4" />
                    {item.label}
                  </span>
                  <span className="block text-xs text-on-surface-variant">{item.note}</span>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

// Route module: the framework renders the default export for this path.
export default AccountActivityPage;
