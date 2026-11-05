import { Link } from 'react-router';
import type { PublicProvider } from '@buybuild/contracts/types';
import { formatPhone } from '@buybuild/utils/formatters';
import { exampleProfessionalDetail, type ProviderContact } from '../provider-contact';
import { ProfessionalProfileTabs } from './ProfessionalProfileTabs';
import { ProfessionalAvatar } from './ReferenceServices';

/**
 * A provider's profile as a card over the directory.
 *
 * The summary comes from the search result already on screen, so it shows at
 * once; the tabs below load services, portfolio and reviews — everything the
 * full page has, without leaving the list.
 */
export function ProviderProfileCard({
  provider: p,
  contact,
  enquiryHref,
  onReveal,
  onEnquire,
}: {
  provider: PublicProvider;
  contact: ProviderContact;
  /** Where Send enquiry goes for a real provider; undefined opens the form in place. */
  enquiryHref?: string;
  onReveal: () => void;
  onEnquire: () => void;
}) {
  const example = exampleProfessionalDetail(p.listingCode);
  const facts = [
    p.averageRating == null
      ? 'Not rated yet'
      : `${p.averageRating.toFixed(1)} ★ · ${p.ratingCount} reviews`,
    `${p.experienceYears}+ years`,
    p.projectsCompleted > 0 ? `${p.projectsCompleted}+ jobs done` : null,
  ].filter((fact): fact is string => fact !== null);
  return (
    <div className="service-profile-card">
      <div className="service-profile-card-head">
        <ProfessionalAvatar provider={p} />
        <div>
          <p className="service-profile-card-trade">{p.category.replace(/_/g, ' ')}</p>
          <div className="service-profile-card-badges">
            {p.isVerified ? <span className="service-verified-label">✓ Verified</span> : null}
            {contact.state === 'public' ? (
              <span className="service-subscribed-label">★ Subscribed</span>
            ) : null}
          </div>
        </div>
      </div>
      <ul className="service-profile-card-facts">
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
        <li>⌖ {[p.locality, p.city].filter(Boolean).join(', ')}</li>
      </ul>
      <p className="service-profile-card-about">
        {p.about || 'This professional has not written a description yet.'}
      </p>
      <div className="service-profile-card-actions">
        {contact.state === 'public' ? (
          <a className="service-button service-button-primary" href={`tel:${contact.phone}`}>
            Call {formatPhone(contact.phone)}
          </a>
        ) : (
          <button
            type="button"
            className="service-button service-button-primary"
            onClick={onReveal}
          >
            Reveal number
          </button>
        )}
        {enquiryHref ? (
          <Link className="service-button service-button-outline" to={enquiryHref}>
            Send enquiry
          </Link>
        ) : (
          <button
            type="button"
            className="service-button service-button-outline"
            onClick={onEnquire}
          >
            Send enquiry
          </button>
        )}
      </div>
      {example ? (
        <p className="service-area-message">
          Example profile — services, photos and reviews are illustrative.
        </p>
      ) : null}
      <ProfessionalProfileTabs code={p.listingCode} initialData={example} tabInUrl={false} />
    </div>
  );
}
