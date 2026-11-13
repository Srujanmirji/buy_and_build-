import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { useSelectedPlace } from '../../../shared/stores/location.store';
import { fetchCataloguePage } from '../../../shared/api/orders.api';
import { toMaterialSKU } from '../../../shared/lib/catalogue';
import { searchListings } from '../../../shared/api/listings-search.api';
import { toFeaturedProperty } from '../featured';
import { SAMPLE_PROPERTIES, SAMPLES_RETIRE_AT } from '../sample-listings';
import { useMarketplaceCollection } from '../use-marketplace-collection';
import { DiscoverySection } from './DiscoverySection';
import { PropertyDiscoveryCard } from './PropertyDiscoveryCard';
import { MaterialDiscoveryCard } from './MaterialDiscoveryCard';
import { ServiceCategories } from './ServiceCategories';

/** How many live listings to look through for ones with a photo worth featuring. */
const FEATURE_CANDIDATES = 24;

export function FeaturedDiscovery() {
  const place = useSelectedPlace();

  /**
   * Real listings with a cover photo, or the samples until there are enough.
   *
   * All one or all the other, never mixed: a sample sitting beside a real
   * listing invites a click on the one that leads nowhere. A failed request
   * still shows its error — the samples stand in for an empty catalogue, not
   * for an outage.
   */
  const properties = useMarketplaceCollection(
    useCallback(async () => {
      const { items } = await searchListings({ limit: FEATURE_CANDIDATES });
      const featurable = items.filter((listing) => listing.coverImageUrl);

      return featurable.length >= SAMPLES_RETIRE_AT
        ? featurable.slice(0, SAMPLES_RETIRE_AT).map(toFeaturedProperty)
        : SAMPLE_PROPERTIES;
    }, []),
  );
  const materials = useMarketplaceCollection(
    useCallback(
      async () =>
        // Four in-stock products that can be bought here; the server puts
        // buyable ones first, so a small page is enough.
        (await fetchCataloguePage({ pincode: place.pincode, inStock: true, limit: 4 })).items
          .filter((sku) => sku.offerId !== null && sku.pricePaise !== null)
          .slice(0, 4)
          .map(toMaterialSKU),
      [place.pincode],
    ),
  );
  const [cartMessage, setCartMessage] = useState('');

  return (
    <>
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
          <PropertyDiscoveryCard key={item.id} item={item} />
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
      <ServiceCategories />
    </>
  );
}
