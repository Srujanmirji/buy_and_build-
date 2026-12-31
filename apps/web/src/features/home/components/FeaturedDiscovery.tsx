import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { useSelectedPlace } from '../../../shared/stores/location.store';
import { fetchCataloguePage } from '../../../shared/api/orders.api';
import { toMaterialSKU } from '../../../shared/lib/catalogue';
import { useIsOrderingOpen } from '../../../shared/hooks/use-materials-ordering';
import { searchListings } from '../../../shared/api/listings-search.api';
import { toFeaturedProperty } from '../featured';
import { useMarketplaceCollection } from '../use-marketplace-collection';
import { DiscoverySection } from './DiscoverySection';
import { PropertyDiscoveryCard } from './PropertyDiscoveryCard';
import { MaterialDiscoveryCard } from './MaterialDiscoveryCard';
import { ServiceCategories } from './ServiceCategories';

/** How many live listings to look through for ones with a photo worth featuring. */
const FEATURE_CANDIDATES = 24;

/** Up to four products a seller here prices; the server puts those first, so a small page is enough. */
async function featuredMaterials(pincode: string, inStock?: true) {
  return (
    (await fetchCataloguePage({ pincode, inStock, limit: 4 })).items
      .filter((sku) => sku.offerId !== null && sku.pricePaise !== null)
      // One row per seller's offer comes back; one card per product goes up.
      .filter((sku, index, all) => all.findIndex((other) => other.id === sku.id) === index)
      .slice(0, 4)
      .map(toMaterialSKU)
  );
}

export function FeaturedDiscovery() {
  const isOrdering = useIsOrderingOpen();
  const place = useSelectedPlace();

  /** Up to four approved listings, the ones with a cover photo first. */
  const properties = useMarketplaceCollection(
    useCallback(async () => {
      const { items } = await searchListings({ limit: FEATURE_CANDIDATES });
      return [...items]
        .sort((a, b) => Number(!a.coverImageUrl) - Number(!b.coverImageUrl))
        .slice(0, 4)
        .map(toFeaturedProperty);
    }, []),
  );
  const materials = useMarketplaceCollection(
    useCallback(async () => {
      const inStock = await featuredMaterials(place.pincode, true);
      // A seller with none in stock can still be asked, just not ordered from.
      // The cards say nothing about stock.
      return inStock.length > 0 || isOrdering ? inStock : featuredMaterials(place.pincode);
    }, [place.pincode, isOrdering]),
  );
  // Nobody here to enquire with: no section, rather than a promise of more.
  const hasNoMaterials =
    !isOrdering && materials.status === 'ready' && materials.items.length === 0;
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
      {!hasNoMaterials && (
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
      )}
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
