import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { ContactRevealSummary, Listing, ReceivedContactReveal } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { formatPhone } from '@buybuild/utils/formatters';
import { fetchMyListings } from '../../../shared/api/listings.api';
import { fetchWaitingEnquiryCount } from '../../../shared/api/marketplace.api';
import { fetchContactReveals, fetchReceivedRevealCounts, fetchReceivedReveals } from '../../../shared/api/reveals.api';
import { fetchShortlist } from '../../../shared/api/shortlist.api';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { useIsApprovedSeller } from '../../../shared/hooks/use-is-approved-seller';
import { useSession } from '../../../shared/stores/session.store';
import { accountActions } from '../account-actions';
import { RecentlyViewed } from '../components/RecentlyViewed';

export const meta = () => [{ title: 'My Account — Buy N Build' }];

type Loaded<T> = { state: 'loading' } | { state: 'ready'; value: T } | { state: 'failed' };

interface Overview {
  listings: Loaded<Listing[]>;
  askedCounts: Loaded<Record<string, number>>;
  savedCount: Loaded<number>;
  allowance: Loaded<ContactRevealSummary>;
  leads: Loaded<ReceivedContactReveal[]>;
}

const LOADING: Overview = {
  listings: { state: 'loading' },
  askedCounts: { state: 'loading' },
  savedCount: { state: 'loading' },
  allowance: { state: 'loading' },
  leads: { state: 'loading' },
};

function settled<T>(result: PromiseSettledResult<T>): Loaded<T> {
  return result.status === 'fulfilled' ? { state: 'ready', value: result.value } : { state: 'failed' };
}

/** The account at a glance: four numbers, what needs doing, and who asked lately. */
export function AccountOverviewPage() {
  const session = useSession();
  const [overview, setOverview] = useState<Overview>(LOADING);

  useEffect(() => {
    let isCurrent = true;
    // Each part stands alone: one failing leaves the others on screen.
    void Promise.allSettled([
      fetchMyListings(),
      fetchReceivedRevealCounts(),
      fetchShortlist().then((list) => list.items.length),
      fetchContactReveals(),
      fetchReceivedReveals(),
    ]).then(([listings, askedCounts, savedCount, allowance, leads]) => {
      if (!isCurrent) return;
      setOverview({
        listings: settled(listings),
        askedCounts: settled(askedCounts),
        savedCount: settled(savedCount),
        allowance: settled(allowance),
        leads: settled(leads),
      });
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  // Asked apart from the rest: only a seller has enquiries, and the server refuses anybody else.
  const isSeller = useIsApprovedSeller();
  const [enquiries, setEnquiries] = useState<Loaded<number>>({ state: 'loading' });
  useEffect(() => {
    if (!isSeller) return;
    let isCurrent = true;
    fetchWaitingEnquiryCount()
      .then((value) => isCurrent && setEnquiries({ state: 'ready', value }))
      .catch(() => isCurrent && setEnquiries({ state: 'failed' }));
    return () => {
      isCurrent = false;
    };
  }, [isSeller]);

  const waitingEnquiries = enquiries.state === 'ready' ? enquiries.value : 0;

  const { listings, askedCounts, savedCount, allowance, leads } = overview;
  const live = listings.state === 'ready' ? listings.value.filter((listing) => listing.status === 'published') : [];
  const asked =
    askedCounts.state === 'ready' ? Object.values(askedCounts.value).reduce((sum, count) => sum + count, 0) : 0;

  return (
    <>
      <section aria-label="At a glance" className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Stat
          to="/account/listings"
          label="Live listings"
          loaded={listings}
          value={`${live.length}`}
          note={listings.state === 'ready' ? `of ${listings.value.length} posted` : undefined}
        />
        <Stat to="/account/leads" label="People who asked for your number" loaded={askedCounts} value={`${asked}`} />
        <Stat
          to="/account/saved"
          label="Saved properties"
          loaded={savedCount}
          value={savedCount.state === 'ready' ? `${savedCount.value}` : ''}
        />
        <Stat
          to="/account/contacts"
          label="Reveals left this month"
          loaded={allowance}
          value={allowance.state === 'ready' ? `${allowance.value.revealsRemaining}` : ''}
          note={allowance.state === 'ready' ? `of ${allowance.value.monthlyQuota}` : undefined}
        />
      </section>

      <section aria-labelledby="overview-actions" className="space-y-3">
        <h2 id="overview-actions" className="font-heading font-black text-lg text-on-surface">
          Needs your attention
        </h2>
        {isSeller && enquiries.state === 'failed' && (
          <p role="alert" className="text-sm font-bold text-error">
            Could not check your material enquiries. <Link to="/seller/enquiries">Open your enquiries</Link> to try again.
          </p>
        )}
        {listings.state === 'loading' ? (
          <p role="status" className="text-sm font-bold text-on-surface-variant">
            Checking your listings…
          </p>
        ) : listings.state === 'failed' ? (
          <p role="alert" className="text-sm font-bold text-error">
            Could not check your listings. <Link to="/account/listings">Open your listings</Link> to try again.
          </p>
        ) : null}
        {(listings.state === 'ready' || waitingEnquiries > 0) && (
          <ActionList
            listings={listings.state === 'ready' ? listings.value : []}
            isOnboarded={session?.user.isOnboarded ?? true}
            waitingEnquiries={waitingEnquiries}
          />
        )}
      </section>

      <section aria-labelledby="overview-leads" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="overview-leads" className="font-heading font-black text-lg text-on-surface">
            Latest leads
          </h2>
          <Link to="/account/leads" className="text-sm font-bold text-primary">
            See all
          </Link>
        </div>
        {leads.state === 'loading' ? (
          <p role="status" className="text-sm font-bold text-on-surface-variant">
            Loading leads…
          </p>
        ) : leads.state === 'failed' ? (
          <p role="alert" className="text-sm font-bold text-error">
            Could not load your leads.
          </p>
        ) : leads.value.length === 0 ? (
          <Card>
            <p className="text-sm text-on-surface-variant">
              {live.length > 0
                ? 'Nobody has asked for your number yet. When someone does, their name and number appear here.'
                : 'Post a property, and the people who ask for your number appear here.'}
            </p>
          </Card>
        ) : (
          <ul className="space-y-2">
            {leads.value.slice(0, 3).map((lead) => (
              <li key={lead.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-on-surface">{lead.buyerName ?? 'A buyer'}</p>
                    <p className="text-xs text-on-surface-variant truncate">asked about {lead.subjectName || lead.subjectCode}</p>
                  </div>
                  <a
                    href={`tel:${lead.buyerPhone}`}
                    className="min-h-[44px] inline-flex items-center text-sm font-bold text-primary no-underline hover:underline tabular-nums"
                  >
                    {formatPhone(lead.buyerPhone)}
                  </a>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <RecentlyViewed limit={4} seeAllTo="/account/activity" />

      <section aria-label="Quick actions" className="flex flex-wrap gap-3">
        <Link
          to="/properties/post"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary-container px-5 text-sm font-black text-on-primary-container no-underline"
        >
          <MarketplaceIcon name="plus" className="h-4 w-4" />
          Post a property
        </Link>
        <Link
          to="/properties"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant px-5 text-sm font-black text-on-surface no-underline hover:bg-surface-container-low"
        >
          <MarketplaceIcon name="search" className="h-4 w-4" />
          Browse properties
        </Link>
      </section>
    </>
  );
}

function Stat({
  to,
  label,
  loaded,
  value,
  note,
}: {
  to: string;
  label: string;
  loaded: Loaded<unknown>;
  value: string;
  note?: string;
}) {
  return (
    <Link
      to={to}
      aria-busy={loaded.state === 'loading'}
      className="block rounded-2xl border border-outline-variant bg-white p-4 no-underline transition-colors hover:border-primary"
    >
      <span className="block text-xs font-semibold text-on-surface-variant">{label}</span>
      <span className="mt-1 block font-heading text-3xl font-black text-on-surface tabular-nums">
        {loaded.state === 'loading' ? '…' : loaded.state === 'failed' ? '—' : value}
      </span>
      <span className="block text-xs text-on-surface-variant mt-0.5 min-h-[1rem]">
        {loaded.state === 'failed' ? 'Unavailable right now' : note}
      </span>
    </Link>
  );
}

function ActionList({
  listings,
  isOnboarded,
  waitingEnquiries,
}: {
  listings: Listing[];
  isOnboarded: boolean;
  waitingEnquiries: number;
}) {
  const actions = accountActions(listings, isOnboarded, waitingEnquiries);
  if (actions.length === 0) {
    return (
      <Card>
        <p className="text-sm text-on-surface-variant">Nothing needs you right now.</p>
      </Card>
    );
  }
  return (
    <ul className="space-y-2">
      {actions.map((action) => (
        <li key={action.key}>
          <Link
            to={action.to}
            className={`flex min-h-[44px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold no-underline ${
              action.isUrgent
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : 'border-outline-variant bg-white text-on-surface hover:border-primary'
            }`}
          >
            <span className="min-w-0">{action.text}</span>
            <MarketplaceIcon name="chevron" className="h-4 w-4 shrink-0 -rotate-90" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Route module: the framework renders the default export for this path.
export default AccountOverviewPage;
