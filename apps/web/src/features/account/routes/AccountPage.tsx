import { useEffect, useState } from 'react';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { Link, useNavigate } from 'react-router';
import { ProfileForm } from '../components/ProfileForm';
import { OrderHistory } from '../components/OrderHistory';
import { ReceivedReveals } from '../components/ReceivedReveals';
import { YourListings } from '../components/YourListings';
import { SavedListings } from '../components/SavedListings';
import { signOut, useSession } from '../../../shared/stores/session.store';
import { usePremium } from '../../../shared/api/premium.api';
import { fetchContactReveals } from '../../../shared/api/reveals.api';
import type { ContactRevealSummary } from '@buybuild/contracts/types';

export function AccountPage() {
  const premium = usePremium();
  const navigate = useNavigate();
  const session = useSession();

  useEffect(() => {
    document.title = 'My Account — Buy N Build';
  }, []);

  // Was two invented reveals of two invented listings, with invented phone
  // numbers, above a card claiming "3 Reveals Remaining" that counted nothing.
  const [reveals, setReveals] = useState<ContactRevealSummary | null>(null);

  useEffect(() => {
    let isCurrent = true;
    fetchContactReveals()
      .then((found) => isCurrent && setReveals(found))
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, []);

  return (
    <div className="py-8 px-4 md:px-8 max-w-container-max mx-auto space-y-8">
      {/*
        Sign out sits in the page header, not at the foot of the page.
        Convention puts destructive actions last, but here that meant scrolling
        past a profile form, an order history, a plan card and a reveal log
        before finding it — on a phone it may as well not have existed.
      */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-primary-container tracking-widest uppercase mb-1 inline-block">
            BUYER ACCOUNT &amp; SUBSCRIPTIONS
          </span>
          <h1 className="font-heading font-extrabold text-3xl text-on-surface">My Account</h1>
        </div>

        <button
          type="button"
          onClick={() => {
            void signOut().then(() => navigate('/'));
          }}
          title="Ends this session everywhere it is used"
          className="shrink-0 rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-50 cursor-pointer bg-transparent"
        >
          Sign out
        </button>
      </header>

      {/* Skipping the details after signing in is allowed; this is where they
          are asked for again, without stopping anything else on the page. */}
      {session && !session.user.isOnboarded ? (
        <Card className="flex flex-wrap items-center justify-between gap-4 border border-amber-200 bg-amber-50">
          <div>
            <p className="font-heading font-bold text-base text-on-surface">Add your details</p>
            <p className="text-sm text-on-surface-variant">
              Your name and address, so orders reach you and owners know who is calling.
            </p>
          </div>
          <Link
            to={`/auth?mode=onboarding&redirect=${encodeURIComponent('/account')}`}
            className="inline-flex min-h-[44px] items-center rounded-xl bg-brand-ink px-4 text-sm font-bold text-white no-underline hover:bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container focus-visible:ring-offset-2"
          >
            Add details
          </Link>
        </Card>
      ) : null}

      {/* First: it is where "someone asked for your number" lands. */}
      <ReceivedReveals />

      <SavedListings />

      <YourListings />

      <ProfileForm />

      <OrderHistory />

      <Card>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant="secondary">Free Buyer Plan</Badge>
              <span className="text-xs text-on-surface-variant">
                {reveals === null
                  ? 'Contact reveals'
                  : `${reveals.monthlyQuota} Contact Reveals / Month`}
              </span>
            </div>
            <h2 className="font-heading font-bold text-xl text-on-surface">
              {reveals === null
                ? 'Loading your reveals…'
                : `${reveals.revealsRemaining} of ${reveals.monthlyQuota} Reveals Remaining This Month`}
            </h2>
          </div>
          {premium?.isEnabled && (
            <Button variant="secondary">
              Upgrade to Premium
            </Button>
          )}
        </div>
      </Card>

      <div>
        <h2 className="font-heading font-bold text-xl text-on-surface mb-4">
          Recent Contact Reveals
        </h2>

        <div className="space-y-3">
          {reveals?.items.length === 0 && (
            <Card>
              <p className="text-sm font-bold text-on-surface">
                You have not revealed any contacts yet.
              </p>
              <p className="text-xs text-on-surface-variant mt-1">
                Numbers you unlock on a listing or a professional appear here.
              </p>
            </Card>
          )}

          {reveals?.items.map((item) => (
            <Card key={item.id} className="flex items-center justify-between">
              <div>
                <Badge variant="neutral" className="mb-1">
                  {item.subjectType === 'listing' ? 'Property Contact' : 'Service Contact'}
                </Badge>
                <h3 className="font-heading font-bold text-sm text-on-surface">
                  {item.subjectName === '' ? item.subjectCode : item.subjectName}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Revealed on {new Date(item.revealedAt).toLocaleDateString('en-IN')}
                </p>
              </div>

              <div className="text-right">
                <span className="font-bold text-sm text-primary-container block">{item.phone}</span>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AccountPage;
