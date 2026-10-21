import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { placeLabel, useSelectedPlace } from '../../shared/stores/location.store';
import { BrandLogo } from '../../shared/components/BrandLogo';
import { useSession } from '../../shared/stores/session.store';
import { LocationPickerModal } from '../../shared/components/LocationPickerModal';
import { PropertiesMegaMenu } from './PropertiesMegaMenu';
import { usePremium } from '../../shared/api/premium.api';
import { MarketplaceIcon } from '../../shared/components/MarketplaceIcon';

export function Header() {
  const premium = usePremium();
  const session = useSession();
  const selectedCity = placeLabel(useSelectedPlace());
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isPropertiesMenuOpen, setIsPropertiesMenuOpen] = useState(false);
  const propertiesTrigger = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  useEffect(() => {
    setIsPropertiesMenuOpen(false);
  }, [location.pathname, location.search]);

  return (
    <header
      className="marketplace-desktop-header"
      onMouseLeave={() => setIsPropertiesMenuOpen(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setIsPropertiesMenuOpen(false);
      }}
    >
      <div className="marketplace-container marketplace-header-content">
        <BrandLogo />
        <nav className="marketplace-main-nav" aria-label="Main Navigation">
          <div
            className="marketplace-properties-nav"
            onMouseEnter={() => setIsPropertiesMenuOpen(true)}
          >
            <NavLink to="/properties">Properties</NavLink>
            <button
              ref={propertiesTrigger}
              type="button"
              aria-label="Browse property categories"
              aria-expanded={isPropertiesMenuOpen}
              onClick={() => setIsPropertiesMenuOpen((open) => !open)}
            >
              <MarketplaceIcon name="chevron" />
            </button>
          </div>
          <NavLink to="/materials">Materials</NavLink>
          <NavLink to="/services">Services</NavLink>
          <NavLink to="/seller">Become a Seller</NavLink>
          <NavLink to="/agent/login">Agent Login</NavLink>
        </nav>
        <div className="marketplace-header-actions">
          <button
            type="button"
            className="marketplace-location-button"
            onClick={() => setIsLocationModalOpen(true)}
            aria-label={`Current location: ${selectedCity}. Click to change or access location.`}
          >
            <MarketplaceIcon name="pin" />
            <span>{selectedCity}</span>
            <MarketplaceIcon name="chevron" />
          </button>
          <Link className="marketplace-header-account" to={session ? '/account' : '/auth'}>
            {session ? (session.user.name?.split(' ')[0] ?? 'Account') : 'Sign In'}
          </Link>
          {premium?.isEnabled && (
            <Link to="/account" className="marketplace-button" aria-label="Go Premium">
              Get Premium
            </Link>
          )}
        </div>
      </div>
      <PropertiesMegaMenu
        triggerRef={propertiesTrigger}
        selectedCity={selectedCity}
        isOpen={isPropertiesMenuOpen}
        onClose={() => setIsPropertiesMenuOpen(false)}
      />
      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
      />
    </header>
  );
}
