import { Link } from 'react-router';
import { addToCart, useCart } from '../../../shared/stores/cart.store';
import { formatINR, formatINRRange } from '@buybuild/utils/formatters';
import { withGstPaise } from '../../../shared/lib/catalogue';
import { useIsOrderingOpen } from '../../../shared/hooks/use-materials-ordering';
import { isBuyable, type MaterialSKU } from '../../../shared/types/materials';
import { MarketplaceImage } from './MarketplaceImage';
import { photoAt } from '../../../shared/lib/photo-size';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

export function MaterialDiscoveryCard({
  item,
  onAdded,
}: {
  item: MaterialSKU;
  onAdded: (message: string) => void;
}) {
  const cart = useCart();
  const isOrdering = useIsOrderingOpen();
  const quantity = cart.find((line) => line.sku.offerId === item.offerId)?.quantity ?? 0;
  const canBuy = isBuyable(item) && item.inStock;
  return (
    <article className="discovery-card discovery-material">
      <Link to={`/materials/${encodeURIComponent(item.id)}`} aria-label={`View ${item.name}`}>
        <MarketplaceImage src={photoAt(item.imageUrl, 480)} alt={item.name} kind="box" />
      </Link>
      <div className="discovery-card-body">
        <h3>
          <Link to={`/materials/${encodeURIComponent(item.id)}`}>{item.name}</Link>
        </h3>
        <p className="discovery-specification">{item.specification}</p>
        {!isOrdering ? (
          <>
            {/* Ordering is off: a range, and the product page to enquire from. */}
            <p className="discovery-price">
              {item.priceRange ? formatINRRange(item.priceRange) : 'Enquire for price'}
              {item.priceRange && <small> /{item.unit} incl. GST</small>}
            </p>
            <Link
              to={`/materials/${encodeURIComponent(item.id)}`}
              className="marketplace-button marketplace-button-outline discovery-cart"
            >
              <MarketplaceIcon name="message" />
              Enquire now
            </Link>
          </>
        ) : (
          <>
        <p className="discovery-price">
          {item.pricePaise === null
            ? 'Enquire for price'
            : formatINR(withGstPaise(item.pricePaise, item.gstRateBp))}
          {item.pricePaise !== null && <small> /{item.unit} incl. GST</small>}
          {/* Set only when above the price with GST (toMaterialSKU). */}
          {item.pricePaise !== null && item.mrpPaise !== null && (
            <del>MRP {formatINR(item.mrpPaise)}</del>
          )}
        </p>
        <button
          type="button"
          className="marketplace-button marketplace-button-outline discovery-cart"
          disabled={!canBuy}
          onClick={() => {
            if (!isBuyable(item) || !item.inStock) return;
            const minimum = item.minOrderQty || 1;
            addToCart(item, minimum);
            onAdded(`${minimum} ${item.unit} of ${item.name} added to your cart.`);
          }}
        >
          <MarketplaceIcon name="cart" />
          {!canBuy
            ? 'Currently unavailable'
            : quantity > 0
              ? `Add more · ${quantity} in cart`
              : 'Add to Cart'}
        </button>
          </>
        )}
      </div>
    </article>
  );
}
