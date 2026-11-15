import { Link } from 'react-router';
import type { PublicProvider } from '@buybuild/contracts/types';
import {
  MarketplaceIcon,
  type MarketplaceIconName,
} from '../../../shared/components/MarketplaceIcon';

const NEXT_STEPS: {
  icon: MarketplaceIconName;
  title: string;
  text: string;
  action: string;
  to: string;
  highlight?: boolean;
}[] = [
  {
    icon: 'camera',
    title: 'Add photos of your work',
    text: 'Cards with real photos get far more interest',
    action: 'Add photos',
    to: '/services/workspace',
  },
  {
    icon: 'shield',
    title: 'Get verified',
    text: 'Earn the green Verified badge with a quick ID check',
    action: 'Verify',
    to: '/services/plans',
  },
  {
    icon: 'star',
    title: 'Become BnB Assured',
    text: 'See who is interested, respond to them and show your number to everyone',
    action: 'See plans',
    to: '/services/plans',
    highlight: true,
  },
];

/** What a new business sees the moment it is listed: it worked, and what to do next. */
export function ListedSuccess({ provider }: { provider: PublicProvider }) {
  const href = `/services/${provider.listingCode}`;
  const share = `Find ${provider.businessName} on Buy N Build: ${
    typeof window === 'undefined' ? '' : window.location.origin
  }${href}`;

  return (
    <div className="listed" role="status">
      <div className="listed-card">
        <span className="listed-tick" aria-hidden="true">
          ✓
        </span>
        <h2>You’re listed!</h2>
        <p>
          People in {provider.city} can now find {provider.businessName}.
        </p>
        <div className="listed-actions">
          <Link className="svc-btn svc-btn-primary" to={href}>
            View my listing
          </Link>
          <a
            className="svc-btn svc-btn-outline"
            href={`https://wa.me/?text=${encodeURIComponent(share)}`}
            target="_blank"
            rel="noreferrer"
          >
            Share on WhatsApp
          </a>
          <Link className="svc-btn svc-btn-outline" to="/account/business">
            Go to dashboard
          </Link>
        </div>
      </div>

      <h3 className="listed-next-title">Get more customers — 3 quick steps</h3>
      <ul className="listed-next">
        {NEXT_STEPS.map((step) => (
          <li key={step.title} className={step.highlight ? 'listed-next-best' : undefined}>
            <span className="listed-next-icon" aria-hidden="true">
              <MarketplaceIcon name={step.icon} />
            </span>
            <div>
              <p className="listed-next-name">{step.title}</p>
              <p>{step.text}</p>
            </div>
            <Link to={step.to}>
              {step.action} <span aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
