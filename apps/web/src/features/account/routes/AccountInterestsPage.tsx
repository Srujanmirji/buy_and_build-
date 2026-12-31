import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { MyInterest } from '@buybuild/contracts/types';
import { savedName } from '@buybuild/contracts/trade-labels';
import { Badge } from '@buybuild/ui/Badge';
import { Card } from '@buybuild/ui/Card';
import { myInterests, timeAgo } from '../../../shared/api/interests.api';
import { EXAMPLE_NOTE, exampleInterests } from '../../../shared/lib/example-business';
import { showExampleProviders } from '../../../shared/lib/provider-contact';

export const meta = () => [{ title: 'My interests — Buy N Build' }];

/** Every business the customer tapped "I'm interested" on, newest first. */
export function AccountInterestsPage() {
  const [items, setItems] = useState<MyInterest[] | null>(null);
  const [isExample, setIsExample] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setError('');
    myInterests()
      .then((found) => isCurrent && setItems(found))
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        // Local dev without the services tables: show the example list.
        if (showExampleProviders) {
          setIsExample(true);
          setItems(exampleInterests);
        } else setError(cause instanceof Error ? cause.message : 'Could not load your interests.');
      });
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  return (
    <section aria-labelledby="interests-heading" className="space-y-4">
      <div>
        <h2 id="interests-heading" className="font-heading font-black text-lg text-on-surface">
          My interests
        </h2>
        <p className="text-sm text-on-surface-variant mt-1">
          Businesses you tapped “I’m interested” on. Your phone number is not shared with them.
        </p>
      </div>
      {isExample ? (
        <p className="service-result-note" role="note">
          {EXAMPLE_NOTE}
        </p>
      ) : null}

      {error ? (
        <Card>
          <p role="alert" className="text-sm font-bold text-error">
            {error}
          </p>
          <button
            type="button"
            className="mt-3 min-h-11 min-w-11 text-sm font-bold text-primary"
            onClick={() => setAttempt((count) => count + 1)}
          >
            Try again
          </button>
        </Card>
      ) : items === null ? (
        <ul className="space-y-3" role="status" aria-label="Loading your interests">
          {[1, 2, 3].map((key) => (
            <li key={key} className="h-20 rounded-2xl bg-surface-container animate-pulse" />
          ))}
        </ul>
      ) : items.length === 0 ? (
        <Card>
          <p className="text-sm font-bold text-on-surface">No interests yet.</p>
          <p className="text-xs text-on-surface-variant mt-1">
            Tap “I’m interested” on a professional and it shows up here.
          </p>
          <Link to="/services" className="mt-3 inline-flex text-sm font-bold text-primary">
            Find a professional →
          </Link>
        </Card>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.listingCode}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <Badge variant="neutral">{savedName(item.service)}</Badge>
                  <p className="font-heading font-bold text-sm text-on-surface mt-1 truncate">
                    {item.businessName}
                  </p>
                  <p className="text-xs text-on-surface-variant">{timeAgo(item.createdAt)}</p>
                </div>
                <Link
                  to={
                    item.category === 'expert_advisory'
                      ? `/services/experts/${item.listingCode}`
                      : `/services/${item.listingCode}`
                  }
                  className="min-h-[44px] inline-flex items-center font-bold text-sm text-primary no-underline hover:underline"
                >
                  View profile →
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Route module: the framework renders the default export for this path.
export default AccountInterestsPage;
