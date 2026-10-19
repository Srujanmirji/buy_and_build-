import { useCallback, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { ContactState } from '@buybuild/ui/ContactPanel';
import { useSelectedPlace } from '../../../lib/locationStore';
import { revealContact } from '../../../lib/reveals.client';
import { fetchCatalogue } from '../../orders/orders.client';
import { toMaterialSKU } from '../../materials/catalogue';
import { searchListings } from '../../properties/listings.search';
import { searchProviders } from '../../services/providers.search';
import { toFeaturedProperty, toFeaturedService } from '../featured';
import { useMarketplaceCollection } from '../use-marketplace-collection';
import { DiscoverySection } from './DiscoverySection';
import { PropertyDiscoveryCard } from './PropertyDiscoveryCard';
import { MaterialDiscoveryCard } from './MaterialDiscoveryCard';
import { ServiceDiscoveryCard } from './ServiceDiscoveryCard';

export function FeaturedDiscovery() {
  const navigate = useNavigate();
  const place = useSelectedPlace();
  const properties = useMarketplaceCollection(
    useCallback(
      async () => (await searchListings({ limit: 4 })).items.slice(0, 4).map(toFeaturedProperty),
      [],
    ),
  );
  const materials = useMarketplaceCollection(
    useCallback(
      async () =>
        (await fetchCatalogue(place.pincode))
          .filter((sku) => sku.offerId !== null && sku.pricePaise !== null)
          .slice(0, 4)
          .map(toMaterialSKU),
      [place.pincode],
    ),
  );
  const services = useMarketplaceCollection(
    useCallback(
      async () => (await searchProviders({})).items.slice(0, 4).map(toFeaturedService),
      [],
    ),
  );
  const [revealError, setRevealError] = useState('');
  const [pending, setPending] = useState<string[]>([]);
  const activeReveals = useRef(new Set<string>());
  const [cartMessage, setCartMessage] = useState('');

  const reveal = async (
    subjectType: 'listing' | 'provider',
    subjectCode: string,
    apply: (contact: ContactState) => void,
  ) => {
    const key = `${subjectType}:${subjectCode}`;
    if (activeReveals.current.has(key)) return;
    activeReveals.current.add(key);
    setPending((current) => [...current, key]);
    setRevealError('');
    try {
      const result = await revealContact(subjectType, subjectCode);
      apply({
        status: 'unlocked',
        phone: result.phone,
        revealQuotaRemaining: result.revealsRemaining,
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not reveal this contact.';
      if (/sign in/i.test(message)) navigate('/auth?redirect=%2F');
      else setRevealError(message);
    } finally {
      activeReveals.current.delete(key);
      setPending((current) => current.filter((value) => value !== key));
    }
  };

  return (
    <>
      {revealError && (
        <div role="alert" className="marketplace-reveal-feedback">
          <span>{revealError}</span>
          <button
            type="button"
            aria-label="Dismiss contact error"
            onClick={() => setRevealError('')}
          >
            Close
          </button>
        </div>
      )}
      <DiscoverySection
        title="Featured Properties"
        description="Find your next home, investment or place to build."
        destination="/properties"
        kind="properties"
        status={properties.status}
        count={properties.items.length}
        retry={properties.retry}
      >
        {properties.items.map((item) => (
          <PropertyDiscoveryCard
            key={item.id}
            item={item}
            pending={pending.includes(`listing:${item.id}`)}
            onReveal={(apply) => {
              void reveal('listing', item.id, apply);
            }}
          />
        ))}
      </DiscoverySection>
      <DiscoverySection
        title="Featured Building Materials"
        description="Construction essentials from local suppliers."
        destination="/materials"
        kind="materials"
        status={materials.status}
        count={materials.items.length}
        retry={materials.retry}
      >
        {materials.items.map((item) => (
          <MaterialDiscoveryCard key={item.offerId} item={item} onAdded={setCartMessage} />
        ))}
      </DiscoverySection>
      {cartMessage && (
        <div className="marketplace-container">
          <div className="marketplace-cart-feedback" role="status">
            <span>{cartMessage}</span>
            <Link className="marketplace-text-link" to="/checkout">
              View cart
            </Link>
          </div>
        </div>
      )}
      <DiscoverySection
        title="Trusted Local Services"
        description="Find experienced professionals for your construction needs."
        destination="/services"
        kind="services"
        status={services.status}
        count={services.items.length}
        retry={services.retry}
      >
        {services.items.map((item) => (
          <ServiceDiscoveryCard
            key={item.id}
            item={item}
            pending={pending.includes(`provider:${item.id}`)}
            onReveal={(apply) => {
              void reveal('provider', item.id, apply);
            }}
          />
        ))}
      </DiscoverySection>
    </>
  );
}
