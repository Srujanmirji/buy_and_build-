import { useState } from 'react';
import { Link } from 'react-router';
import { formatINR } from '@buybuild/utils/formatters';
import { usePremium } from '../../../shared/api/premium.api';
import { TrustBadge } from '../../../shared/components/TrustBadge';
import '../../../styles/services-reference.css';

export const meta = () => [{ title: 'Plans for businesses — Buy N Build' }];

const FREE = [
  { yes: true, text: 'Listed in your trade and area' },
  { yes: true, text: 'Profile with photos and reviews' },
  { yes: true, text: 'See how many people are interested' },
  { yes: false, text: 'See who is interested' },
  { yes: false, text: 'Respond to interested people' },
  { yes: false, text: 'Number hidden — customers tap “Reveal number”' },
];

const ASSURED = [
  'Everything in Free',
  'See who is interested in you',
  'Respond in one tap — they get a notification',
  'Your number shown to everyone',
  'Shown first in your area',
  'BnB Assured badge on your card',
];

/** Free against BnB Assured. The price is the site's premium price, set by the admin. */
export function PlansPage() {
  const premium = usePremium();
  const [yearly, setYearly] = useState(false);
  const [asked, setAsked] = useState(false);
  const monthly = premium?.pricePaise ?? null;

  return (
    <div className="services-reference svc-page">
      <div className="svc-plans">
        <header className="svc-plans-head">
          <p className="svc-hero-eyebrow">For businesses</p>
          <h1>Get more calls from people near you</h1>
          <p>No commission on any job — you keep everything you earn.</p>
          <div className="svc-plans-toggle" role="group" aria-label="Billing period">
            <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>
              Monthly
            </button>
            <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>
              Yearly <span>· 2 months free</span>
            </button>
          </div>
        </header>

        <div className="svc-plans-grid">
          <section className="svc-plan" aria-labelledby="plan-free">
            <h2 id="plan-free">Free listing</h2>
            <p className="svc-plan-price">
              ₹0 <span>forever</span>
            </p>
            <ul>
              {FREE.map((item) => (
                <li key={item.text} className={item.yes ? undefined : 'svc-plan-no'}>
                  <span aria-hidden="true">{item.yes ? '✓' : '✕'}</span>
                  {item.text}
                </li>
              ))}
            </ul>
            <Link className="svc-btn svc-btn-outline" to="/services/list-your-business">
              List my business free
            </Link>
          </section>

          <section className="svc-plan svc-plan-best" aria-labelledby="plan-assured">
            <span className="svc-plan-flag">Most calls</span>
            <div className="svc-plan-title">
              <h2 id="plan-assured">BnB Assured</h2>
              <TrustBadge subscribed verified />
            </div>
            <p className="svc-plan-price">
              {monthly === null ? (
                <span className="svc-plan-loading">
                  {premium === null ? 'Loading price…' : 'Price coming soon'}
                </span>
              ) : (
                <>
                  {formatINR(yearly ? monthly * 10 : monthly)}{' '}
                  <span>{yearly ? '/ year' : '/ month'}</span>
                </>
              )}
            </p>
            {monthly !== null && !yearly ? (
              <p className="svc-plan-alt">or {formatINR(monthly * 10)} / year</p>
            ) : null}
            <ul>
              {ASSURED.map((text) => (
                <li key={text}>
                  <span aria-hidden="true">✓</span>
                  {text}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="svc-btn svc-btn-primary"
              onClick={() => setAsked(true)}
            >
              Get BnB Assured
            </button>
            <p className="svc-plan-note" role={asked ? 'status' : undefined}>
              {asked
                ? 'Online payment opens soon. Your free listing stays live meanwhile.'
                : 'Needs a verified ID · cancel anytime · UPI or card'}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default PlansPage;
