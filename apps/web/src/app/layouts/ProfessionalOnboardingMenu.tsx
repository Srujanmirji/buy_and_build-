import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router';
import { MarketplaceIcon } from '../../shared/components/MarketplaceIcon';

/** Header entry shared by business and service listing, immediately after Services. */
export function ProfessionalOnboardingMenu({ onOpen }: { onOpen?: () => void }) {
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
        if (event.currentTarget.open) onOpen?.();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && ref.current) {
          ref.current.open = false;
          ref.current.querySelector('summary')?.focus();
        }
      }}
    >
      <summary>
        List my business or service <MarketplaceIcon name="chevron" />
      </summary>
      <nav aria-label="List my business or service" className="marketplace-onboarding-menu">
        <NavLink to="/services/become-a-provider">List a business or service</NavLink>
        <NavLink to="/seller">Become a silver seller</NavLink>
        <NavLink to="/agent/login">Agent login</NavLink>
      </nav>
    </details>
  );
}
