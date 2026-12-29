import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useSession } from '../../../shared/stores/session.store';
import { AccountMenu } from './AccountMenu';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import { UnreadBadge } from '../../../shared/components/UnreadBadge';
import { ICON_TIP } from '../../../shared/lib/icon-tip';
import { LocationPickerModal } from '../../../shared/components/LocationPickerModal';
import { tabFromParams } from '../../../shared/lib/property-filters';
import { propertyUrl } from '../property-search';
import {
  BUYER_CATEGORIES,
  CATEGORY_SECTION,
  PROPERTY_NAV,
  navigationContent,
} from '../property-navigation';
import { PropertyMegaMenu } from './PropertyMegaMenu';
import { PropertyIcon } from './PropertyIcon';

export function PropertyBrand() {
  return (
    // Named by its visible words; the tagline is decoration, so the name stays "Buy N Build".
    <Link className="property-brand" to="/">
      <span className="property-brand-mark">
        <img src="/logo-mark.png" alt="" width={624} height={312} fetchPriority="low" />
      </span>
      <span>
        Buy N Build<small aria-hidden="true">Homes today. A better tomorrow.</small>
      </span>
    </Link>
  );
}

const SECTION_NAV = {
  buy: 'Buy',
  rent: 'Rent',
  pg: 'PG',
  commercial: 'Commercial',
  plots: 'Plots / Land',
} as const;

export function PropertyHeader() {
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const place = useSelectedPlace();
  const city = params.get('city') || placeLabel(place);
  const [isLocationOpen, setIsLocationOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [category, setCategory] = useState('Buy a Home');
  const [compact, setCompact] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // On the results page, the menu for the section being browsed stays marked.
  const current =
    location.pathname === '/properties/search' ? SECTION_NAV[tabFromParams(params)] : null;
  const header = useRef<HTMLElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 280);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setActive(null);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);
  useEffect(() => {
    if (mobileOpen) {
      drawer.current?.showModal();
      const previous = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = previous;
      };
    }
    if (drawer.current?.open) drawer.current.close();
    return undefined;
  }, [mobileOpen]);

  function closeMenus() {
    setActive(null);
    setMobileOpen(false);
  }
  function changeCity(value: string) {
    const next = new URLSearchParams(params);
    next.set('city', value);
    next.delete('page');
    // A listing page has no city filter to change, so go to the search.
    if (location.pathname === '/properties' || location.pathname === '/properties/search')
      setParams(next);
    else navigate(`/properties?${next}`);
    closeMenus();
  }
  function openMenu(value: string) {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setActive(value);
  }

  return (
    <header
      className="property-header"
      ref={header}
      data-compact={compact}
      onMouseLeave={() => {
        closeTimer.current = setTimeout(() => setActive(null), 180);
      }}
      onMouseEnter={() => {
        if (closeTimer.current) clearTimeout(closeTimer.current);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && active) {
          event.preventDefault();
          setActive(null);
          trigger.current?.focus();
        }
        if (['ArrowDown', 'ArrowUp'].includes(event.key) && active) {
          const items = Array.from(
            header.current?.querySelectorAll<HTMLElement>(
              '#property-mega-panel a, #property-mega-panel button',
            ) || [],
          );
          if (items.length) {
            event.preventDefault();
            const current = items.indexOf(document.activeElement as HTMLElement);
            items[
              (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
            ]?.focus();
          }
        }
      }}
    >
      <div className="property-header-inner property-container">
        <PropertyBrand />
        <nav className="property-desktop-nav" aria-label="Property navigation">
          {PROPERTY_NAV.map((item) => (
            <button
              type="button"
              key={item}
              aria-expanded={active === item}
              aria-controls="property-mega-panel"
              data-active={active === item}
              aria-current={current === item ? 'page' : undefined}
              onMouseEnter={() => openMenu(item)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  trigger.current = event.currentTarget;
                  openMenu(item);
                  requestAnimationFrame(() =>
                    header.current
                      ?.querySelector<HTMLElement>(
                        '#property-mega-panel button, #property-mega-panel a',
                      )
                      ?.focus(),
                  );
                }
              }}
              onClick={(event) => {
                trigger.current = event.currentTarget;
                setActive(active === item ? null : item);
              }}
            >
              <span>{item}</span>
              <PropertyIcon name="chevron" />
            </button>
          ))}
        </nav>
        <form
          className="property-compact-search"
          key={location.search}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const next = new URLSearchParams(params);
            const q = String(data.get('q') || '').trim();
            if (q) next.set('q', q);
            else next.delete('q');
            if (data.get('tab') === 'rent') next.set('tab', 'rent');
            else next.delete('tab');
            next.set('city', city);
            next.delete('page');
            // Scrolled down, this is the sticky search bar: it always lands on results.
            navigate(`/properties/search?${next}`);
          }}
        >
          <label className="sr-only" htmlFor="compact-intent">
            Buy or rent
          </label>
          <select
            id="compact-intent"
            name="tab"
            defaultValue={tabFromParams(params) === 'rent' ? 'rent' : 'buy'}
          >
            <option value="buy">Buy</option>
            <option value="rent">Rent</option>
          </select>
          <label className="sr-only" htmlFor="compact-search">
            Search properties
          </label>
          <input
            id="compact-search"
            name="q"
            defaultValue={params.get('q') || ''}
            placeholder="Search locality, project or landmark"
          />
          <button type="submit" aria-label="Search properties" data-tip="Search properties" className={`relative ${ICON_TIP}`}>
            <PropertyIcon name="search" />
          </button>
        </form>
        <div className="property-header-actions">
          <Link className="property-post-link" to="/properties/post">
            Post Property <span>Free</span>
          </Link>
          <button
            type="button"
            className="property-header-city"
            aria-label={`Searching in ${city}. Change location`}
            onClick={() => setIsLocationOpen(true)}
          >
            <PropertyIcon name="pin" />
            <span>{city}</span>
            <PropertyIcon name="chevron" />
          </button>
          {session ? (
            <AccountMenu session={session} />
          ) : (
            <Link className={`property-icon-button relative ${ICON_TIP}`} to="/auth" aria-label="Login / Register" data-tip="Login / Register">
              <PropertyIcon name="user" />
            </Link>
          )}
          <button
            className={`property-icon-button property-mobile-toggle relative ${ICON_TIP}`}
            type="button"
            aria-label="Open property navigation"
            data-tip="Open property navigation"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          >
            <PropertyIcon name="menu" />
          </button>
        </div>
      </div>
      {active && (
        <PropertyMegaMenu
          section={active}
          category={category}
          city={city}
          onCategory={setCategory}
          onClose={closeMenus}
        />
      )}
      <dialog
        aria-label="Property navigation menu"
        className="property-mobile-drawer"
        ref={drawer}
        onClose={() => setMobileOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setMobileOpen(false);
        }}
      >
        <div className="property-drawer-heading">
          <PropertyBrand />
          <button
            className={`property-icon-button relative ${ICON_TIP}`}
            type="button"
            aria-label="Close property navigation"
            data-tip="Close property navigation"
            onClick={() => setMobileOpen(false)}
          >
            <PropertyIcon name="close" />
          </button>
        </div>
        <nav aria-label="Mobile property navigation">
          {PROPERTY_NAV.map((item) => {
            const content = navigationContent(item, 'Buy a Home', city);
            return (
              <details key={item}>
                <summary>
                  {item}
                  <PropertyIcon name="chevron" />
                </summary>
                {item === CATEGORY_SECTION
                  ? BUYER_CATEGORIES.map((buyerCategory) => {
                      const buyerContent = navigationContent(item, buyerCategory, city);
                      return (
                        <details key={buyerCategory}>
                          <summary>
                            {buyerCategory}
                            <PropertyIcon name="chevron" />
                          </summary>
                          {[...buyerContent.links, ...buyerContent.popular].map((link) => (
                            <Link key={link.label} to={link.href} onClick={closeMenus}>
                              {link.label}
                            </Link>
                          ))}
                        </details>
                      );
                    })
                  : [...content.links, ...content.popular].map((link) => (
                      <Link key={link.label} to={link.href} onClick={closeMenus}>
                        {link.label}
                      </Link>
                    ))}
              </details>
            );
          })}
          <Link to="/properties/post" onClick={closeMenus}>
            Post Property
          </Link>
          <Link to={session ? '/account' : '/auth'} onClick={closeMenus}>
            {session ? session.user.name : 'Login / Register'}
            <UnreadBadge className="ml-1.5" />
          </Link>
          <Link to={propertyUrl(city)} onClick={closeMenus}>
            All properties in {city}
          </Link>
        </nav>
      </dialog>
      <LocationPickerModal
        isOpen={isLocationOpen}
        onClose={() => setIsLocationOpen(false)}
        onSelectCity={changeCity}
      />
    </header>
  );
}
