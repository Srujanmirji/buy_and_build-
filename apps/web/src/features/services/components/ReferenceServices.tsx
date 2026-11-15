import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import type { ProfessionalDetail, PublicProvider } from '@buybuild/contracts/types';
import { formatPhone } from '@buybuild/utils/formatters';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { RevealContactCard } from '../../../shared/components/RevealContactCard';
import {
  LOCKED_CONTACT,
  findExampleProvider,
  providerPhoto,
  providerServiceNames,
  type ProviderContact,
} from '../../../shared/lib/provider-contact';
import { ExampleRevealCard } from './ExampleContact';
import { InterestDialog } from './InterestDialog';
import { ProviderProfileCard } from './ProviderProfileCard';
import { TrustBadge } from '../../../shared/components/TrustBadge';
import '../../../styles/services-reference.css';

export function ServicesDialog({
  title,
  onClose,
  children,
  wide = false,
  hideTitle = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Room for a whole profile. */
  wide?: boolean;
  /** For content that shows its own heading; the title still names the dialog. */
  hideTitle?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    return () => dialog?.close?.();
  }, []);
  return (
    <dialog
      className={`services-reference service-dialog${wide ? ' service-dialog-wide' : ''}`}
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="service-dialog-heading">
        <h2 className={hideTitle ? 'sr-only' : undefined}>{title}</h2>
        <button type="button" aria-label="Close dialog" onClick={onClose}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function ReferenceServicesNav() {
  return (
    <nav className="service-directory-switch" aria-label="Services navigation">
      <NavLink end to="/services">
        Service providers
      </NavLink>
      <NavLink to="/services/experts">Expert advisors</NavLink>
    </nav>
  );
}

export function ServicesBanner({ expert }: { expert: boolean }) {
  return (
    <section
      className={`service-directory-banner${expert ? ' service-directory-banner-expert' : ''}`}
    >
      <img
        src={expert ? '/trade_contractor_banner.jpg' : '/repairs_technician_banner.jpg'}
        alt=""
      />
      <div className="service-banner-copy">
        <p>
          {expert
            ? 'Advice for every stage of your project'
            : 'Local professionals for your next project'}
        </p>
        <h1>
          {expert ? (
            <>
              Consult with
              <br />
              <span>industry experts</span>
            </>
          ) : (
            <>
              Connect with
              <br />
              <span>service providers</span>
            </>
          )}
        </h1>
        <p>
          {expert
            ? 'Engineers, architects and project advisors. Choose expertise that fits your plans.'
            : 'Electricians, plumbers, painters and more. Find the right professional in your area.'}
        </p>
      </div>
    </section>
  );
}

export function CheckboxFilters({
  heading,
  options,
  selected,
  onChange,
  moreLabel,
}: {
  heading: string;
  options: { value: string; label: string }[];
  selected: string[];
  onChange: (value: string) => void;
  moreLabel: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? options : options.slice(0, 5);
  return (
    <fieldset className="service-filter-panel">
      <legend>{heading}</legend>
      {shown.map((option) => (
        <label className="service-filter-option" key={option.value}>
          <input
            type="checkbox"
            checked={selected.includes(option.value)}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
      {options.length > 5 ? (
        <button
          type="button"
          className="service-show-more"
          aria-label={expanded ? `Fewer ${moreLabel}` : `More ${moreLabel}`}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Show less ⌃' : 'Show more ⌄'}
        </button>
      ) : null}
    </fieldset>
  );
}

export function ProfessionalAvatar({
  provider,
  small = false,
}: {
  provider: PublicProvider;
  small?: boolean;
}) {
  const initials = provider.businessName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('');
  return (
    <span className={`service-avatar${small ? ' service-avatar-small' : ''}`} aria-hidden="true">
      {initials}
      {provider.isVerified ? (
        <span className="service-verified" title="Verified provider">
          ✓
        </span>
      ) : null}
    </span>
  );
}

export function ReferenceProfessionalCard({
  provider: p,
  profile,
  expert,
  contact = LOCKED_CONTACT,
}: {
  provider: PublicProvider;
  profile?: ProfessionalDetail['profile'];
  expert: boolean;
  contact?: ProviderContact;
}) {
  const [expanded, setExpanded] = useState(false),
    [connect, setConnect] = useState(false),
    [enquire, setEnquire] = useState(false),
    [profileOpen, setProfileOpen] = useState(false),
    [profileReveal, setProfileReveal] = useState(false);
  const isExample = findExampleProvider(p.listingCode) !== undefined;
  const href = expert ? `/services/experts/${p.listingCode}` : `/services/${p.listingCode}`;
  const category = p.category.replace(/_/g, ' ');
  const services = providerServiceNames(p.listingCode);
  // What an interested customer can pick: the services offered, else the trade itself.
  const interestServices = services.length
    ? services
    : [category.charAt(0).toUpperCase() + category.slice(1)];
  const dialogs = (
    <>
      {connect ? (
        <ServicesDialog title={`Connect with ${p.businessName}`} onClose={() => setConnect(false)}>
          {isExample ? (
            <ExampleRevealCard listingCode={p.listingCode} businessName={p.businessName} />
          ) : (
            <RevealContactCard
              subjectType="provider"
              subjectCode={p.listingCode}
              redirectTo={`${href}#contact`}
              heading="Provider contact"
              signInPrompt="Sign in to connect with this professional"
              sharesWith="business"
            />
          )}
        </ServicesDialog>
      ) : null}
      {profileOpen ? (
        <ServicesDialog
          title={p.businessName}
          wide
          hideTitle
          onClose={() => {
            setProfileOpen(false);
            setProfileReveal(false);
          }}
        >
          <ProviderProfileCard
            provider={p}
            contact={contact}
            onReveal={() => setProfileReveal(true)}
            onEnquire={() => {
              setProfileOpen(false);
              setEnquire(true);
            }}
          />
          {profileReveal ? (
            isExample ? (
              <ExampleRevealCard listingCode={p.listingCode} businessName={p.businessName} />
            ) : (
              <RevealContactCard
                subjectType="provider"
                subjectCode={p.listingCode}
                redirectTo={`${href}#contact`}
                heading="Provider contact"
                signInPrompt="Sign in to connect with this professional"
                sharesWith="business"
              />
            )
          ) : null}
        </ServicesDialog>
      ) : null}
      {enquire ? (
        <InterestDialog
          listingCode={p.listingCode}
          businessName={p.businessName}
          services={interestServices}
          interestCount={p.interestCount}
          isExample={isExample}
          onClose={() => setEnquire(false)}
        />
      ) : null}
    </>
  );

  const photo = providerPhoto(p.listingCode);
  const subscribed = contact.state === 'public';
  const specializations = profile?.specializations ?? [];
  return (
    <article className={`svc-row-card${subscribed ? ' svc-row-card-subscribed' : ''}`}>
      <Link to={href} className="svc-row-media" aria-label={`View ${p.businessName}'s profile`}>
        {photo ? <img src={photo} alt="" loading="lazy" /> : <ProfessionalAvatar provider={p} />}
      </Link>
      <div className="svc-row-main">
        {p.isVerified ? (
          <div className="svc-row-tags">
            <TrustBadge subscribed={subscribed} verified={p.isVerified} />
          </div>
        ) : null}
        <h3>
          <Link to={href}>{p.businessName}</Link>
        </h3>
        <p className="svc-row-trade">
          {(expert
            ? [profile?.headline || category, ...(profile?.expertTypes ?? [])]
            : [category, ...(services.length ? services : p.locality ? [p.locality] : [])]
          ).join(' • ')}
        </p>
        <div className="svc-row-meta">
          <span>
            <MarketplaceIcon name="pin" className="svc-meta-icon" />
            {p.city}
          </span>
          <span>
            <MarketplaceIcon name="star" className="svc-meta-icon svc-meta-star" />
            {p.averageRating == null ? (
              'Not rated yet'
            ) : (
              <>
                <strong>{p.averageRating.toFixed(1)}</strong>&nbsp;({p.ratingCount} reviews)
              </>
            )}
          </span>
          <span>
            <MarketplaceIcon name="briefcase" className="svc-meta-icon" />
            {p.experienceYears}+ years
          </span>
        </div>
        {expert && specializations.length ? (
          <div className="svc-row-specialties">
            {specializations.slice(0, expanded ? undefined : 3).map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
            {specializations.length > 3 && !expanded ? (
              <button type="button" onClick={() => setExpanded(true)}>
                +{specializations.length - 3} more
              </button>
            ) : null}
          </div>
        ) : null}
        <p className="svc-row-about">
          {p.about ||
            'Explore this professional’s services and contact them to discuss your project.'}
        </p>
      </div>
      <div className="svc-row-actions">
        {subscribed ? (
          <a className="svc-btn svc-btn-primary" href={`tel:${contact.phone}`}>
            <MarketplaceIcon name="phone" className="svc-btn-icon" />
            {formatPhone(contact.phone)}
          </a>
        ) : (
          <button
            type="button"
            className="svc-btn svc-btn-outline"
            onClick={() => setConnect(true)}
          >
            <MarketplaceIcon name="phone" className="svc-btn-icon" />
            Reveal number
          </button>
        )}
        <div className="svc-row-links">
          <button type="button" onClick={() => setProfileOpen(true)}>
            View profile <span aria-hidden="true">→</span>
          </button>
          <button type="button" onClick={() => setEnquire(true)}>
            I’m interested
          </button>
        </div>
        {p.interestCount ? (
          <p className="svc-row-interest">
            <strong>{p.interestCount}</strong> interested this month
          </p>
        ) : null}
      </div>
      {dialogs}
    </article>
  );
}
