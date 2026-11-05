import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import type { ProfessionalDetail, PublicProvider } from '@buybuild/contracts/types';
import { formatINR, formatPhone } from '@buybuild/utils/formatters';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { RevealContactCard } from '../../../shared/components/RevealContactCard';
import { LOCKED_CONTACT, findExampleProvider, type ProviderContact } from '../provider-contact';
import { ExampleEnquiryForm, ExampleRevealCard } from './ExampleContact';
import { ProviderProfileCard } from './ProviderProfileCard';
import '../services-reference.css';

export function ServicesDialog({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Room for tabbed content, such as a whole profile. */
  wide?: boolean;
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
        <h2>{title}</h2>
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
  fee,
  expert,
  contact = LOCKED_CONTACT,
}: {
  provider: PublicProvider;
  profile?: ProfessionalDetail['profile'];
  fee?: number | null;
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
  return (
    <article
      className={`service-professional-card ${expert ? 'service-expert-card' : 'service-provider-card'}`}
    >
      <div className="service-card-intro">
        <Link to={href} aria-label={`View ${p.businessName}'s profile`}>
          <ProfessionalAvatar provider={p} small={expert} />
        </Link>
        <div className="service-card-heading">
          <h3>
            <Link to={href}>{p.businessName}</Link>
          </h3>
          <p className={expert ? 'service-card-headline' : 'service-card-trade'}>
            {profile?.headline || category}
          </p>
          {expert ? <p className="service-card-types">{profile?.expertTypes.join(', ')}</p> : null}
        </div>
        {expert ? (
          <span className="service-rating">
            {p.averageRating == null ? 'New' : `${p.averageRating.toFixed(1)} ★`}
          </span>
        ) : null}
      </div>
      <div className="service-card-body">
        {!expert ? (
          <p className="service-connect-label">
            Connect directly <span>with this professional</span>
          </p>
        ) : null}
        <p className={expanded ? 'service-description' : 'service-description service-truncated'}>
          {p.about ||
            'Explore this professional’s services and contact them to discuss your project.'}
        </p>
        {(p.about?.length ?? 0) > 140 ? (
          <button
            type="button"
            className="service-expand"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Show less' : 'Show more'}
          </button>
        ) : null}
        <div className="service-card-facts">
          {!expert ? (
            <span className="service-rating">
              {p.averageRating == null ? 'Not rated' : `${p.averageRating.toFixed(1)} ★`}
            </span>
          ) : null}
          <span className={expert ? 'service-experience' : ''}>◇ {p.experienceYears}+ years</span>
          {!expert ? (
            <span>
              ⌖ {p.city}
              {p.locality ? ` · ${p.locality}` : ''}
            </span>
          ) : null}
          {p.isVerified ? <span className="service-verified-label">✓ Verified</span> : null}
          {!expert && contact.state === 'public' ? (
            <span className="service-subscribed-label">★ Subscribed</span>
          ) : null}
        </div>
        {expert && profile ? (
          <>
            <div className="service-specialties">
              {profile.specializations.slice(0, expanded ? undefined : 3).map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
              {profile.specializations.length > 3 && !expanded ? (
                <button type="button" onClick={() => setExpanded(true)}>
                  +{profile.specializations.length - 3} more
                </button>
              ) : null}
            </div>
            <div className="service-modes">
              {profile.consultationModes.map((mode) => (
                <span key={mode}>
                  ✓{' '}
                  {mode === 'video'
                    ? 'Video call'
                    : mode === 'chat'
                      ? 'Private chat'
                      : 'Site visit'}
                </span>
              ))}
            </div>
          </>
        ) : null}
      </div>
      {expert ? (
        <div className="service-fee-strip">
          <span>⌖ {p.city}</span>
          <p>
            Consultation fee: <strong>{fee == null ? 'Not available' : formatINR(fee)}</strong>
          </p>
        </div>
      ) : null}
      <div className="service-card-actions">
        <div>
          {expert ? (
            fee != null ? (
              <Link className="service-button service-button-primary" to={`${href}/book`}>
                Book now
              </Link>
            ) : (
              <button className="service-button service-button-primary" disabled>
                No appointments
              </button>
            )
          ) : contact.state === 'public' ? (
            <a className="service-button service-button-primary" href={`tel:${contact.phone}`}>
              Call {formatPhone(contact.phone)}
            </a>
          ) : (
            <button
              className="service-button service-button-primary"
              onClick={() => setConnect(true)}
            >
              <MarketplaceIcon name="message" className="h-4 w-4" />
              Reveal number
            </button>
          )}
          {!expert ? (
            <small>
              {contact.state === 'public'
                ? 'Number shared by this subscribed provider.'
                : 'Contact reveal uses your BuyNBuild allowance.'}
            </small>
          ) : null}
        </div>
        {expert ? null : isExample ? (
          <button
            type="button"
            className="service-button service-button-outline"
            onClick={() => setEnquire(true)}
          >
            Send enquiry
          </button>
        ) : (
          <Link
            className="service-button service-button-outline"
            to={`/services/request?provider=${encodeURIComponent(p.listingCode)}&category=${encodeURIComponent(p.category)}`}
          >
            Send enquiry
          </Link>
        )}
        {expert ? (
          <Link className="service-button service-button-outline" to={href}>
            View profile
          </Link>
        ) : (
          <button
            type="button"
            className="service-button service-button-outline"
            onClick={() => setProfileOpen(true)}
          >
            View profile
          </button>
        )}
        {!expert ? (
          <Link className="service-button service-button-support" to="/support">
            Need support
          </Link>
        ) : null}
      </div>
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
          onClose={() => {
            setProfileOpen(false);
            setProfileReveal(false);
          }}
        >
          <ProviderProfileCard
            provider={p}
            contact={contact}
            enquiryHref={
              isExample
                ? undefined
                : `/services/request?provider=${encodeURIComponent(p.listingCode)}&category=${encodeURIComponent(p.category)}`
            }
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
        <ServicesDialog
          title={`Send enquiry to ${p.businessName}`}
          onClose={() => setEnquire(false)}
        >
          <ExampleEnquiryForm businessName={p.businessName} onClose={() => setEnquire(false)} />
        </ServicesDialog>
      ) : null}
    </article>
  );
}
