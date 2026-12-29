import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { placeLabel, useSelectedPlace } from '../../shared/stores/location.store';
import { LocationPickerModal } from '../../shared/components/LocationPickerModal';
import { BrandLogo } from '../../shared/components/BrandLogo';
import { useSession } from '../../shared/stores/session.store';
import { usePremium } from '../../shared/api/premium.api';
import { MarketplaceIcon } from '../../shared/components/MarketplaceIcon';
import { UnreadBadge } from '../../shared/components/UnreadBadge';
import { ProfessionalOnboardingMenu } from './ProfessionalOnboardingMenu';
import { ICON_TIP } from '../../shared/lib/icon-tip';
import { useLinkPrefetch } from '../../shared/lib/use-link-prefetch';

export function MobileHeader() {
  const selectedCity = placeLabel(useSelectedPlace());
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const session = useSession();
  const premium = usePremium();
  const prefetch = useLinkPrefetch();
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  return (
    <header
      className="marketplace-mobile-header [@media(max-height:275px)]:!relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}
    >
      <div className="marketplace-mobile-header-content">
        <BrandLogo compact />
        <div className="marketplace-mobile-header-actions">
          <button
            className="marketplace-location-button"
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setIsLocationModalOpen(true);
            }}
            aria-label={`Current location: ${selectedCity}. Click to change or access location.`}
          >
            <MarketplaceIcon name="pin" />
            <span>{selectedCity}</span>
          </button>
          <Link
            to={session ? '/account' : '/auth'}
            prefetch={prefetch}
            className="marketplace-icon-button group relative"
          >
            {/* Hidden from screen readers, so the tip is not read as a second name. */}
            <span
              aria-hidden="true"
              data-tip={session ? 'My account' : 'Sign in'}
              className={`pointer-events-none absolute inset-0 group-focus-visible:after:block [@media(hover:hover)]:group-hover:after:block ${ICON_TIP}`}
            />
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 21c0-8 14-8 14 0" />
            </svg>
            <span className="sr-only">{session ? 'My account' : 'Sign in'}</span>
            <UnreadBadge className="absolute right-0 top-0.5" />
          </Link>
          <button
            ref={menuButton}
            type="button"
            className={`marketplace-icon-button relative ${ICON_TIP}`}
            data-tip={menuOpen ? 'Close menu' : 'Open menu'}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-main-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MarketplaceIcon name={menuOpen ? 'close' : 'menu'} />
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav
          id="mobile-main-menu"
          className="marketplace-mobile-menu"
          aria-label="Mobile main navigation"
        >
          <Link to="/properties">Properties</Link>
          <Link to="/materials" prefetch={prefetch}>
            Materials
          </Link>
          <Link to="/services" prefetch={prefetch}>
            Services
          </Link>
          <ProfessionalOnboardingMenu />
          {premium?.isEnabled && <Link to="/premium" prefetch={prefetch}>
              Get Premium
            </Link>}
          <Link to="/support" prefetch={prefetch}>
            Help &amp; support
          </Link>
        </nav>
      )}
      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
      />
    </header>
  );
}
