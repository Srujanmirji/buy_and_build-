import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { ProfessionalDetail, PublicProvider } from '@buybuild/contracts/types';
import { zProfessionalDetail } from '@buybuild/contracts/schemas';
import { savedName, tradeName } from '@buybuild/contracts/trade-labels';
import { formatPhone } from '@buybuild/utils/formatters';
import { type ProviderContact } from '../../../shared/lib/provider-contact';
import { exampleProfessionalDetail, providerPhoto } from '../directory-examples';
import { serviceCall } from '../services.api';
import { ProfessionalAvatar } from './ReferenceServices';
import { TrustBadge } from '../../../shared/components/TrustBadge';
import { photoAt } from '../../../shared/lib/photo-size';

/**
 * A provider's whole profile as a card over the directory: who they are, how
 * to reach them, what they offer, past work and reviews, in one scroll.
 *
 * The header comes from the search result already on screen, so it shows at
 * once; services, portfolio and reviews load beneath it.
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
  const [detail, setDetail] = useState<ProfessionalDetail | null>(example ?? null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  const photo = providerPhoto(p.listingCode);

  useEffect(() => {
    if (example) return;
    let current = true;
    setError('');
    serviceCall(`/professionals/${encodeURIComponent(p.listingCode)}`, zProfessionalDetail)
      .then((result) => {
        if (current) setDetail(result);
      })
      .catch((cause: unknown) => {
        if (current)
          setError(cause instanceof Error ? cause.message : 'Could not load this profile.');
      });
    return () => {
      current = false;
    };
    // `example` is derived from the listing code, which is in the list.
  }, [p.listingCode, attempt]);

  const services = detail?.offerings.map((offering) => offering.title) ?? [];
  return (
    <div className="svc-profile">
      {example ? <span className="svc-profile-example">Example profile</span> : null}
      <header className="svc-profile-head">
        <div className="svc-profile-photo">
          {photo ? <img src={photo} alt="" /> : <ProfessionalAvatar provider={p} />}
        </div>
        <div className="svc-profile-identity">
          <h2>{p.businessName}</h2>
          <p className="svc-profile-trade">
            {savedName(detail?.profile?.headline ?? '') || tradeName(p.category)}
          </p>
          <ul className="svc-profile-meta">
            <li>⌖ {[p.locality, p.city].filter(Boolean).join(', ')}</li>
            <li>{p.experienceYears}+ years</li>
            {p.projectsCompleted > 0 ? <li>{p.projectsCompleted}+ jobs done</li> : null}
            <li>
              {p.averageRating == null ? (
                'Not rated yet'
              ) : (
                <>
                  <strong className="svc-row-rating">★ {p.averageRating.toFixed(1)}</strong> (
                  {p.ratingCount})
                </>
              )}
            </li>
          </ul>
          {p.isVerified ? (
            <div className="svc-row-tags">
              <TrustBadge subscribed={contact.state === 'public'} verified={p.isVerified} />
            </div>
          ) : null}
          <div className="svc-profile-actions">
            {contact.state === 'public' ? (
              <a className="svc-btn svc-btn-primary" href={`tel:${contact.phone}`}>
                Call {formatPhone(contact.phone)}
              </a>
            ) : (
              <button type="button" className="svc-btn svc-btn-primary" onClick={onReveal}>
                Reveal number
              </button>
            )}
            {enquiryHref ? (
              <Link className="svc-btn svc-btn-outline" to={enquiryHref}>
                I’m interested
              </Link>
            ) : (
              <button type="button" className="svc-btn svc-btn-outline" onClick={onEnquire}>
                I’m interested
              </button>
            )}
          </div>
        </div>
      </header>

      <section className="svc-profile-section">
        <h3>About</h3>
        <p>{p.about || 'This professional has not written a description yet.'}</p>
      </section>

      {error ? (
        <div className="svc-profile-section" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="svc-btn svc-btn-outline"
            onClick={() => retry((n) => n + 1)}
          >
            Try again
          </button>
        </div>
      ) : !detail ? (
        <div className="svc-profile-section" role="status">
          <div className="svc-profile-skeleton animate-pulse" />
          <span className="sr-only">Loading services and reviews…</span>
        </div>
      ) : (
        <>
          {detail.profile?.isExpert ? (
            <section className="svc-profile-section">
              <h3>Expertise</h3>
              <div className="svc-chips">
                {[...detail.profile.expertTypes, ...detail.profile.specializations].map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
              {detail.profile.languages.length ? (
                <p className="svc-profile-note">Speaks {detail.profile.languages.join(', ')}</p>
              ) : null}
            </section>
          ) : null}
          <section className="svc-profile-section">
            <h3>Services offered</h3>
            <div className="svc-chips">
              {(services.length ? services : [tradeName(p.category)]).map((service) => (
                <span key={service}>{service}</span>
              ))}
            </div>
            <p className="svc-profile-note">Price agreed directly with the professional.</p>
          </section>

          {detail.portfolio.length ? (
            <section className="svc-profile-section">
              <h3>Past work</h3>
              <div className="svc-portfolio">
                {detail.portfolio.map((item) => (
                  <figure key={item.id}>
                    {item.imageUrl ? (
                      <img
                        src={photoAt(item.imageUrl, 480)}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    ) : null}
                    <figcaption>
                      <strong>{item.title}</strong>
                      <span>
                        {item.year} · {item.city}
                      </span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          ) : null}

          <section className="svc-profile-section">
            <h3>Customer reviews</h3>
            {detail.reviews.length ? (
              <ul className="svc-reviews">
                {detail.reviews.map((review) => (
                  <li key={review.id}>
                    <span className="svc-review-avatar" aria-hidden="true">
                      ★
                    </span>
                    <div>
                      <p className="svc-review-stars" aria-label={`${review.rating} out of 5`}>
                        {'★'.repeat(review.rating)}
                        <span>{'★'.repeat(5 - review.rating)}</span> {review.rating.toFixed(1)}
                      </p>
                      <p>{review.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="svc-profile-note">No reviews from completed jobs yet.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
