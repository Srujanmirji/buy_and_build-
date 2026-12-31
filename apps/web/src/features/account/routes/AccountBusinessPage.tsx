import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { OwnProvider, ProviderInterestSummary, PublicProvider } from '@buybuild/contracts/types';
import { savedName, tradeName } from '@buybuild/contracts/trade-labels';
import { Card } from '@buybuild/ui/Card';
import { TrustBadge } from '../../../shared/components/TrustBadge';
import { interestSummary, timeAgo } from '../../../shared/api/interests.api';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { EXAMPLE_NOTE, exampleBusiness, exampleSummary } from '../../../shared/lib/example-business';
import { showExampleProviders } from '../../../shared/lib/provider-contact';
import { BusinessEditForm } from '../components/BusinessEditForm';
import { BusinessStatusPanel } from '../components/BusinessStatusPanel';
import { VerificationChecks } from '../components/VerificationChecks';
import '../../../styles/services-reference.css';

export const meta = () => [{ title: 'My business — Buy N Build' }];

const profileHref = (provider: PublicProvider) =>
  provider.category === 'expert_advisory'
    ? `/services/experts/${provider.listingCode}`
    : `/services/${provider.listingCode}`;

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="biz-stat">
      <p className="biz-stat-label">{label}</p>
      <p className="biz-stat-value">{value}</p>
      {note ? <p className="biz-stat-note">{note}</p> : null}
    </div>
  );
}

/**
 * Interest in one business. On a free listing the owner sees how many people
 * are interested, in what and where — never who. The response carries no names
 * or numbers, so there is nothing here to unhide.
 */
function InterestPanel({ provider, shareHref }: { provider: PublicProvider; shareHref?: string }) {
  const [summary, setSummary] = useState<ProviderInterestSummary | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setSummary(null);
    setError('');
    interestSummary(provider.listingCode)
      .then((found) => isCurrent && setSummary(found))
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        // Local dev without the services tables: show the example numbers.
        if (showExampleProviders) setSummary(exampleSummary);
        else setError(cause instanceof Error ? cause.message : 'Could not load interest.');
      });
    return () => {
      isCurrent = false;
    };
  }, [provider.listingCode, attempt]);

  if (error)
    return (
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
    );

  if (!summary)
    return (
      <div className="biz-stats" role="status" aria-label="Loading interest">
        {[1, 2, 3, 4].map((key) => (
          <div key={key} className="biz-stat h-24 animate-pulse" />
        ))}
      </div>
    );

  const change = summary.thisMonth - summary.lastMonth;
  const maxArea = Math.max(1, ...summary.areas.map((area) => area.count));

  return (
    <>
      <div className="biz-stats">
        <Stat
          label="Interested this month"
          value={String(summary.thisMonth)}
          note={change > 0 ? `▲ ${change} more than last month` : undefined}
        />
        <Stat
          label="This week"
          value={String(summary.thisWeek)}
          note={summary.today ? `${summary.today} today` : undefined}
        />
        <Stat
          label="Most wanted service"
          value={summary.topService ? savedName(summary.topService.name) : '—'}
          note={
            summary.topService
              ? `${summary.topService.count} of ${summary.thisMonth} people`
              : undefined
          }
        />
        <Stat
          label="Rating"
          value={provider.averageRating == null ? 'New' : `${provider.averageRating.toFixed(1)} ★`}
          note={`${provider.ratingCount} reviews`}
        />
      </div>

      <div className="biz-grid">
        <section className="biz-card" aria-labelledby="interest-heading">
          <h3 id="interest-heading">Latest interest</h3>
          {summary.recent.length === 0 ? (
            <div className="biz-empty">
              <p>No one has tapped “I’m interested” yet.</p>
              <p>Share your listing and add photos of your work to get noticed.</p>
              {shareHref ? (
                <a className="svc-btn svc-btn-outline" href={shareHref} target="_blank" rel="noreferrer">
                  Share my listing
                </a>
              ) : null}
            </div>
          ) : (
            <ul className="biz-interest-list">
              {summary.recent.map((item) => (
                <li key={`${item.createdAt}-${item.service}`}>
                  <span className="biz-lock" aria-hidden="true">
                    🔒
                  </span>
                  <div>
                    <p className="biz-hidden-name">Name hidden</p>
                    <p>
                      Interested in {savedName(item.service)}
                      {item.area ? ` · ${item.area}` : ''} · {timeAgo(item.createdAt)}
                    </p>
                  </div>
                  <span className="biz-pill">Locked</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="biz-side">
          <section className="biz-card biz-upsell" aria-labelledby="upsell-heading">
            <p className="biz-upsell-tag">BnB Assured</p>
            <h3 id="upsell-heading">
              {summary.thisMonth
                ? `${summary.thisMonth} ${summary.thisMonth === 1 ? 'person wants' : 'people want'} your service.`
                : 'Nobody has asked yet this month.'}
            </h3>
            <p>
              Coming soon: see who is interested and respond to them, show your number to everyone,
              and appear first in your area.
            </p>
            <Link className="svc-btn svc-btn-outline" to="/services/plans">
              What BnB Assured will include
            </Link>
          </section>

          {summary.areas.length ? (
            <section className="biz-card" aria-labelledby="areas-heading">
              <h3 id="areas-heading">Where interest comes from</h3>
              <ul className="biz-areas">
                {summary.areas.map((area) => (
                  <li key={area.name}>
                    <span>{area.name}</span>
                    <span className="biz-bar">
                      <span style={{ width: `${(area.count / maxArea) * 100}%` }} />
                    </span>
                    <span>{area.count}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}

/** The business owner's dashboard: interest, plan and the quick things to do. */
export function AccountBusinessPage() {
  // The example business is public-only: it has no status or feedback of its own.
  const [businesses, setBusinesses] = useState<
    (PublicProvider & Partial<Pick<OwnProvider, 'status' | 'reviewerFeedback'>>)[] | null
  >(null);
  const [isExample, setIsExample] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [params, setParams] = useSearchParams();
  /** The business whose edit form is open. Keyed, so switching business never shows it on another. */
  const [editing, setEditing] = useState<string | null>(null);
  /**
   * The outcome of the owner's last change, kept across the reload a failure
   * triggers. Keyed to its business, so a change that lands after the owner
   * switched to another one is not reported on the wrong dashboard.
   */
  const [notice, setNotice] = useState<{ code: string; text: string; isError: boolean } | null>(
    null,
  );
  const noticeRef = useRef<HTMLParagraphElement>(null);

  // The button pressed is gone by now; move focus to the outcome so it is read out.
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  useEffect(() => {
    let isCurrent = true;
    setError('');
    myBusinesses()
      .then((found) => {
        if (!isCurrent) return;
        const example = showExampleProviders && found.length === 0;
        setIsExample(example);
        setBusinesses(example ? [exampleBusiness] : found);
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        if (showExampleProviders) {
          setIsExample(true);
          setBusinesses([exampleBusiness]);
        } else setError(cause instanceof Error ? cause.message : 'Could not load your business.');
      });
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  if (error)
    return (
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
    );

  if (!businesses)
    return (
      <div className="space-y-4" role="status" aria-label="Loading your business">
        <div className="h-16 rounded-2xl bg-surface-container animate-pulse" />
        <div className="h-48 rounded-2xl bg-surface-container animate-pulse" />
      </div>
    );

  if (businesses.length === 0)
    return (
      <Card>
        <h2 className="font-heading font-black text-lg text-on-surface">List your business free</h2>
        <p className="text-sm text-on-surface-variant mt-1">
          Get found by people building near you. It takes two minutes and there is no commission.
        </p>
        <Link
          className="svc-btn svc-btn-primary mt-4 inline-flex"
          to="/services/list-your-business"
        >
          List my business
        </Link>
      </Card>
    );

  // The business in the URL, so a shared or reloaded link opens the same one.
  const current =
    businesses.find((business) => business.listingCode === params.get('business')) ??
    businesses[0]!;
  const shareText = `Find ${current.businessName} on Buy N Build: ${
    typeof window === 'undefined' ? '' : window.location.origin
  }${profileHref(current)}`;
  // The example has no status; a real business links out only while people can see it.
  const isLive = current.status === undefined || current.status === 'published';
  const isUnlisted = current.status === 'archived';
  const owned = isExample ? null : (current as OwnProvider);
  const isEditing = editing === current.listingCode;
  const shownNotice = notice?.code === current.listingCode ? notice : null;
  const shareHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  /** Swap in the business as the server now has it, and say what happened. */
  const replace = (next: OwnProvider, message: string) => {
    setBusinesses((all) =>
      all ? all.map((business) => (business.id === next.id ? next : business)) : all,
    );
    setEditing((code) => (code === next.listingCode ? null : code));
    setNotice({ code: next.listingCode, text: message, isError: false });
  };
  /** A change failed, perhaps because the business moved under us: say why and reload it. */
  const failed = (code: string, message: string) => {
    setNotice({ code, text: message, isError: true });
    setAttempt((count) => count + 1);
  };

  return (
    <section className="services-reference biz-dashboard" aria-labelledby="business-heading">
      {isExample ? (
        <p className="service-result-note" role="note">
          {EXAMPLE_NOTE}
        </p>
      ) : null}
      <div className="biz-head">
        <div>
          <p className="biz-eyebrow">Your business</p>
          <h2 id="business-heading">{current.businessName}</h2>
          <p className="biz-sub">
            {tradeName(current.category)} ·{' '}
            {[current.locality, current.city].filter(Boolean).join(', ')}
          </p>
        </div>
        <div className="biz-head-actions">
          <TrustBadge subscribed={false} verified={current.isVerified} />
          {isLive ? (
            <>
              <Link className="svc-btn svc-btn-outline" to={profileHref(current)}>
                View my listing
              </Link>
              <a
                className="svc-btn svc-btn-primary"
                href={shareHref}
                target="_blank"
                rel="noreferrer"
              >
                Share on WhatsApp
              </a>
            </>
          ) : null}
        </div>
      </div>

      {shownNotice ? (
        <p
          ref={noticeRef}
          tabIndex={-1}
          className={shownNotice.isError ? 'biz-notice' : 'biz-notice biz-notice-done'}
          role={shownNotice.isError ? 'alert' : 'status'}
        >
          {shownNotice.text}
        </p>
      ) : null}

      {owned ? (
        <BusinessStatusPanel
          key={owned.listingCode}
          business={owned}
          isLocked={isEditing}
          onEdit={() => setEditing(owned.listingCode)}
          onChanged={replace}
          onFailed={failed}
        />
      ) : null}

      {owned && isEditing && !isUnlisted ? (
        <BusinessEditForm
          key={`edit-${owned.listingCode}`}
          business={owned}
          onSaved={(next) => replace(next, 'Saved. Our team will check the changes.')}
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {businesses.length > 1 ? (
        <label className="biz-switch">
          Business
          <select
            value={current.listingCode}
            onChange={(event) => {
              setEditing(null);
              setParams({ business: event.target.value }, { replace: true });
            }}
          >
            {businesses.map((business) => (
              <option key={business.listingCode} value={business.listingCode}>
                {business.businessName}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {isUnlisted ? null : (
        <>
          {owned ? (
            <VerificationChecks
              key={owned.id}
              providerId={owned.id}
              onBadgeChange={(isVerified) =>
                setBusinesses((all) =>
                  all
                    ? all.map((business) =>
                        business.id === owned.id ? { ...business, isVerified } : business,
                      )
                    : all,
                )
              }
            />
          ) : null}
          <InterestPanel provider={current} shareHref={isLive && !isExample ? shareHref : undefined} />

          <nav className="biz-quick" aria-label="Manage your business">
            <Link to="/services/workspace">Services and work photos</Link>
            {isLive ? <Link to={`${profileHref(current)}#reviews`}>See reviews</Link> : null}
            <Link to="/services/plans">Plans</Link>
          </nav>
        </>
      )}
    </section>
  );
}

// Route module: the framework renders the default export for this path.
export default AccountBusinessPage;
