import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { placeLabel, useSelectedPlace } from '../../shared/stores/location.store';
import { BrandLogo } from '../../shared/components/BrandLogo';
import { useSession } from '../../shared/stores/session.store';
import { LocationPickerModal } from '../../shared/components/LocationPickerModal';
import { PropertiesMegaMenu } from './PropertiesMegaMenu';
import { ServicesMegaMenu } from './ServicesMegaMenu';
import { ProfessionalOnboardingMenu } from './ProfessionalOnboardingMenu';
import { usePremium } from '../../shared/api/premium.api';
import { MarketplaceIcon } from '../../shared/components/MarketplaceIcon';
import { UnreadBadge } from '../../shared/components/UnreadBadge';
import { ICON_TIP } from '../../shared/lib/icon-tip';
import { useLinkPrefetch } from '../../shared/lib/use-link-prefetch';

export function Header() {
  const premium = usePremium();
  const prefetch = useLinkPrefetch();
  const session = useSession();
  const selectedCity = placeLabel(useSelectedPlace());
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isPropertiesMenuOpen, setIsPropertiesMenuOpen] = useState(false);
  const propertiesTrigger = useRef<HTMLButtonElement>(null);
  const [isServicesMenuOpen, setIsServicesMenuOpen] = useState(false);
  const servicesTrigger = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  /** Pointing at an arrow opened its menu, so the click that follows has nothing left to do. */
  const isOpenedByPointing = useRef(false);
  /** Opened with the keyboard: focus goes in once the menu is on the page. */
  const isFocusDue = useRef(false);
  const closeMenus = () => {
    setIsPropertiesMenuOpen(false);
    setIsServicesMenuOpen(false);
  };
  const toggleMenu = (event: MouseEvent, isOpen: boolean, setIsOpen: (isOpen: boolean) => void) => {
    // A key press on a button is a click with no count.
    const isByKey = event.detail === 0;
    const isAnswered = !isByKey && isOpen && isOpenedByPointing.current;
    isOpenedByPointing.current = false;
    if (isAnswered) return;
    isFocusDue.current = isByKey && !isOpen;
    closeMenus();
    setIsOpen(!isOpen);
  };
  useEffect(() => {
    if (!isFocusDue.current) return;
    isFocusDue.current = false;
    header.current?.querySelector<HTMLElement>('[data-mega-menu] button')?.focus();
  }, [isPropertiesMenuOpen, isServicesMenuOpen]);
  const location = useLocation();
  useEffect(() => {
    setIsPropertiesMenuOpen(false);
    setIsServicesMenuOpen(false);
  }, [location.pathname, location.search]);

  return (
    <header
      ref={header}
      className="marketplace-desktop-header"
      onMouseLeave={closeMenus}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        if ((event.target as Element).closest('[data-mega-menu]')) {
          (isPropertiesMenuOpen ? propertiesTrigger : servicesTrigger).current?.focus();
        }
        closeMenus();
      }}
    >
      <div className="marketplace-container marketplace-header-content">
        <BrandLogo />
        <nav className="marketplace-main-nav" aria-label="Main Navigation">
          <div
            className="marketplace-properties-nav"
            onMouseEnter={() => {
              isOpenedByPointing.current = !isPropertiesMenuOpen;
              setIsServicesMenuOpen(false);
              setIsPropertiesMenuOpen(true);
            }}
          >
            <NavLink to="/properties">Properties</NavLink>
            <button
              ref={propertiesTrigger}
              type="button"
              aria-label="Browse property categories"
              data-tip="Browse property categories"
              className={`relative ${ICON_TIP}`}
              aria-expanded={isPropertiesMenuOpen}
              onClick={(event) => toggleMenu(event, isPropertiesMenuOpen, setIsPropertiesMenuOpen)}
            >
              <MarketplaceIcon name="chevron" />
            </button>
          </div>
          <NavLink to="/materials" prefetch={prefetch} onMouseEnter={closeMenus}>
            Materials
          </NavLink>
          <div
            className="marketplace-properties-nav"
            onMouseEnter={() => {
              isOpenedByPointing.current = !isServicesMenuOpen;
              setIsPropertiesMenuOpen(false);
              setIsServicesMenuOpen(true);
            }}
          >
            <NavLink to="/services" prefetch={prefetch}>
              Services
            </NavLink>
            <button
              ref={servicesTrigger}
              type="button"
              aria-label="Browse service categories"
              data-tip="Browse service categories"
              className={`relative ${ICON_TIP}`}
              aria-expanded={isServicesMenuOpen}
              onClick={(event) => toggleMenu(event, isServicesMenuOpen, setIsServicesMenuOpen)}
            >
              <MarketplaceIcon name="chevron" />
            </button>
          </div>
          <ProfessionalOnboardingMenu onOpen={closeMenus} />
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
          <Link
            className="marketplace-header-account"
            to={session ? '/account' : '/auth'}
            prefetch={prefetch}
          >
            <span className="truncate">
              {session ? (session.user.name?.split(' ')[0] ?? 'Account') : 'Sign In'}
            </span>
            <UnreadBadge className="relative ml-1.5 shrink-0" />
          </Link>
          {premium?.isEnabled && (
            <Link to="/premium" prefetch={prefetch} className="marketplace-button">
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
      <ServicesMegaMenu
        triggerRef={servicesTrigger}
        selectedCity={selectedCity}
        isOpen={isServicesMenuOpen}
        onClose={() => setIsServicesMenuOpen(false)}
      />
      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
      />
    </header>
  );
}
