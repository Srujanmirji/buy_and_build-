import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { MarketplaceIcon } from '../../shared/components/MarketplaceIcon';
import { useIsApprovedSeller } from '../../shared/hooks/use-is-approved-seller';

/** Header entry shared by business and service listing, immediately after Services. */
export function ProfessionalOnboardingMenu({ onOpen }: { onOpen?: () => void }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const location = useLocation();
  const [wasOpened, setWasOpened] = useState(false);
  const hasShop = useIsApprovedSeller(wasOpened);
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [location.pathname, location.search]);
  return (
    <details
      ref={ref}
      className="marketplace-onboarding-nav"
      onToggle={(event) => {
        if (!event.currentTarget.open) return;
        setWasOpened(true);
        onOpen?.();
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
        {hasShop ? <NavLink to="/seller/materials">My shop</NavLink> : <NavLink to="/seller">Become a Seller</NavLink>}
        <NavLink to="/agent/login">Agent login</NavLink>
      </nav>
    </details>
  );
}
