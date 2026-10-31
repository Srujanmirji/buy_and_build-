import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ReceivedContactReveal } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { formatPhone } from '@buybuild/utils/formatters';
import { fetchReceivedReveals } from '../../../shared/api/reveals.api';

/**
 * Who asked for your number — the owner's half of a reveal.
 *
 * Revealing a number used to be one-way: the buyer got the owner's, and the
 * owner had no idea anyone was interested until the phone rang, if it did.
 * Now each buyer agrees, before revealing, that the owner sees their name and
 * number here, so the owner can call back.
 */
export function ReceivedReveals() {
  const [leads, setLeads] = useState<ReceivedContactReveal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  // Opened from one listing's card: show that listing's leads only.
  const [params] = useSearchParams();
  const only = params.get('listing');
  const shown = only ? leads.filter((lead) => lead.subjectCode === only) : leads;

  useEffect(() => {
    let isCurrent = true;
    fetchReceivedReveals()
      .then((found) => {
        if (!isCurrent) return;
        setLeads(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setError(cause instanceof Error ? cause.message : 'Could not load who asked for your number.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  return (
    <section aria-labelledby="leads-heading" className="space-y-3" id="leads">
      <h2 id="leads-heading" className="font-heading font-black text-lg text-on-surface">
        Who asked for your number
      </h2>

      {only && !isLoading && !error ? (
        <p className="text-sm text-on-surface-variant">
          Leads for one listing. The count on your listing includes buyers who chose not to share their details, so it
          can be higher. <Link to="/account/leads" className="font-bold text-primary">Show all leads</Link>
        </p>
      ) : null}

      {isLoading ? (
        <Card>
          <p role="status" className="text-sm font-bold text-on-surface-variant py-6 text-center">
            Loading…
          </p>
        </Card>
      ) : error ? (
        <Card>
          <p role="alert" className="text-sm font-bold text-error py-6 text-center">
            {error}
          </p>
        </Card>
      ) : shown.length === 0 ? (
        <Card>
          <p className="text-sm text-on-surface-variant py-6 text-center">
            Nobody yet. When someone reveals your number on a property or business you have
            listed, their name and number appear here so you can call them back.
          </p>
        </Card>
      ) : (
        <ul className="space-y-3" data-testid="received-reveals">
          {shown.map((lead) => (
            <li key={lead.id}>
              <Card padding="none" className="p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-heading font-bold text-sm text-on-surface">
                    {lead.buyerName ?? 'A buyer'}
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Asked about{' '}
                    <Link
                      to={`/${lead.subjectType === 'listing' ? 'properties' : 'services'}/${lead.subjectCode}`}
                      className="font-bold text-on-surface underline-offset-2 hover:underline"
                    >
                      {lead.subjectName === '' ? lead.subjectCode : lead.subjectName}
                    </Link>{' '}
                    on {new Date(lead.revealedAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <a
                  href={`tel:${lead.buyerPhone}`}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant px-4 text-sm font-black text-on-surface no-underline hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                >
                  {formatPhone(lead.buyerPhone)}
                </a>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
