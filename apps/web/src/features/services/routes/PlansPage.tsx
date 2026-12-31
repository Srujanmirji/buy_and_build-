import type { MetaFunction } from 'react-router';
import { Link } from 'react-router';
import '../../../styles/services-reference.css';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'Plans for businesses — Buy N Build',
    description:
      'What a free business listing on Buy N Build includes, and what BnB Assured will add when it opens.',
    url: pageUrl(matches, '/services/plans'),
  });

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
  'BnB Assured badge on your card, once we have verified you',
];

/**
 * Free against BnB Assured. Nobody can buy BnB Assured yet, so it says so:
 * no price, no billing period and no button that leads nowhere.
 */
export function PlansPage() {
  return (
    <div className="services-reference svc-page">
      <div className="svc-plans">
        <header className="svc-plans-head">
          <p className="svc-hero-eyebrow">For businesses</p>
          <h1>Get more calls from people near you</h1>
          <p>No commission on any job — you keep everything you earn.</p>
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

          <section className="svc-plan" aria-labelledby="plan-assured">
            <h2 id="plan-assured">BnB Assured</h2>
            <p className="svc-plan-price">Coming soon</p>
            <h3>What it will include</h3>
            <ul>
              {ASSURED.map((text) => (
                <li key={text}>
                  <span aria-hidden="true">✓</span>
                  {text}
                </li>
              ))}
            </ul>
            <p className="svc-plan-note">Your free listing keeps working in the meantime.</p>
          </section>
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default PlansPage;
