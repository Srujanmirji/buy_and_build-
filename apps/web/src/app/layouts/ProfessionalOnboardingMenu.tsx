import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router';
import { MarketplaceIcon } from '../../shared/components/MarketplaceIcon';

/** Header entry shared by both onboarding journeys, immediately after Services. */
export function ProfessionalOnboardingMenu({ onOpen }: { onOpen: () => void }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const location = useLocation();
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [location.pathname, location.search]);
  return (
    <details
      ref={ref}
      className="marketplace-onboarding-nav"
      onToggle={(event) => {
        if (event.currentTarget.open) onOpen();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && ref.current) {
          ref.current.open = false;
          ref.current.querySelector('summary')?.focus();
        }
      }}
    >
      <summary>
        Join as a professional <MarketplaceIcon name="chevron" />
      </summary>
      <nav aria-label="Professional onboarding" className="marketplace-onboarding-menu">
        <NavLink to="/services/become-a-provider">Become a service provider</NavLink>
        <NavLink to="/services/become-an-expert">Become an expert advisor</NavLink>
      </nav>
    </details>
  );
}
