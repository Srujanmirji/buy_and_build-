import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { ContactRevealSummary } from '@buybuild/contracts/types';
import { Badge } from '@buybuild/ui/Badge';
import { Card } from '@buybuild/ui/Card';
import { usePremium } from '../../../shared/api/premium.api';
import { fetchContactReveals } from '../../../shared/api/reveals.api';
import { RowsSkeleton } from './RowsSkeleton';

const resetDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });

/**
 * The buyer's side of contact: this month's allowance, and every number they
 * have unlocked, so a number seen once can be found again.
 */
export function RevealedContacts() {
  const premium = usePremium();
  const [reveals, setReveals] = useState<ContactRevealSummary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    fetchContactReveals()
      .then((found) => isCurrent && setReveals(found))
      .catch((cause: unknown) => isCurrent && setError(cause instanceof Error ? cause.message : 'Could not load your contacts.'));
    return () => {
      isCurrent = false;
    };
  }, []);

  return (
    <section aria-labelledby="contacts-heading" className="space-y-4">
      <h2 id="contacts-heading" className="font-heading font-black text-lg text-on-surface">
        Contacts
      </h2>

      <Card>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <Badge variant="secondary">Free plan</Badge>
            <p className="font-heading font-bold text-xl text-on-surface mt-2 tabular-nums">
              {reveals === null
                ? error
                  ? 'Your allowance is unavailable right now'
                  : 'Loading your allowance…'
                : `${reveals.revealsRemaining} of ${reveals.monthlyQuota} reveals left this month`}
            </p>
            {reveals?.revealsRemaining === 0 && reveals.resetsAt && (
              <p className="text-sm text-on-surface-variant mt-1">
                They come back on {resetDate.format(new Date(reveals.resetsAt))}.
              </p>
            )}
          </div>
          {premium?.isEnabled && (
            <Link to="/premium" className="text-primary font-bold text-sm hover:underline">
              About Premium →
            </Link>
          )}
        </div>
      </Card>

      {error ? (
        <p role="alert" className="text-sm font-bold text-error">
          {error}
        </p>
      ) : reveals === null ? (
        <RowsSkeleton label="Loading your contacts…" height="6.5rem" />
      ) : reveals.items.length === 0 ? (
        <Card>
          <p className="text-sm font-bold text-on-surface">You have not revealed any numbers yet.</p>
          <p className="text-xs text-on-surface-variant mt-1">
            Numbers you unlock on a property or a professional are kept here.
          </p>
          <Link to="/properties" className="mt-1 inline-flex min-h-[44px] items-center text-sm font-bold text-primary">
            Browse properties
          </Link>
        </Card>
      ) : (
        <ul className="space-y-3">
          {reveals.items.map((item) => (
            <li key={item.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <Badge variant="neutral">{item.subjectType === 'listing' ? 'Property' : 'Professional'}</Badge>
                  <p className="font-heading font-bold text-sm text-on-surface mt-1 truncate">
                    {item.subjectName === '' ? item.subjectCode : item.subjectName}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    Revealed {new Date(item.revealedAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-3">
                  <a
                    href={`tel:${item.phone}`}
                    className="min-h-[44px] inline-flex items-center font-bold text-sm text-primary no-underline hover:underline tabular-nums"
                  >
                    {item.phone}
                  </a>
                  {item.secondaryPhone ? (
                    <span className="text-xs text-on-surface-variant">
                      Also{' '}
                      <a
                        href={`tel:${item.secondaryPhone}`}
                        className="min-h-[44px] inline-flex items-center font-bold text-sm text-primary no-underline hover:underline tabular-nums"
                      >
                        {item.secondaryPhone}
                      </a>
                    </span>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
