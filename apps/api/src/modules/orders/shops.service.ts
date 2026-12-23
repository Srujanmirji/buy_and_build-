import type {
  NearbySellerList,
  SellerStorePage,
  ProductOptions,
  ShopProduct,
  StockingSellerList,
} from '@buybuild/contracts/types';

import { BadRequestError, NotFoundError } from '../../platform/http/app-error.js';
import type { OrdersRepository } from './orders.repository.js';
import { priceRange, withGst } from './price-range.js';

type Repository = Pick<
  OrdersRepository,
  'listSellersNearby' | 'findSellerHere' | 'sellerExists' | 'listSellerShop' | 'listSellersStocking' | 'findProductOptions'
>;

const PINCODE = /^[1-9][0-9]{5}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHOP_PAGE_DEFAULT = 24;
const SHOP_PAGE_MAX = 60;

/**
 * A pincode is required: "near you" means nothing without one, and the whole
 * list of sellers is not something to hand to anyone who asks.
 */
export function requirePincode(value: unknown): string {
  const pincode = typeof value === 'string' ? value.trim() : '';
  if (!PINCODE.test(pincode)) {
    throw new BadRequestError('INVALID_PINCODE', 'A pincode is six digits.');
  }
  return pincode;
}

function wholeNumber(value: unknown, fallback: number, max: number, name: string): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw new BadRequestError('INVALID_FILTER', `${name} must be a whole number from 1 to ${max}.`);
  }
  return parsed;
}

/**
 * A seller's price becomes a range here, on the way out. The exact figure is
 * read so the range can be worked out, and goes no further.
 */
function toShopProduct(row: {
  skuCode: string;
  name: string;
  brandName: string;
  category: string;
  categoryName: string;
  unit: string;
  imageUrl: string | null;
  inStock: boolean;
  pricePaise: number | bigint;
  gstRateBp: number;
}): ShopProduct | null {
  const range = priceRange([withGst(Number(row.pricePaise), row.gstRateBp)]);
  if (range === null) return null;
  return {
    skuCode: row.skuCode,
    name: row.name,
    brandName: row.brandName,
    category: row.category,
    categoryName: row.categoryName,
    unit: row.unit,
    imageUrl: row.imageUrl,
    inStock: row.inStock,
    priceRange: range,
  };
}

const isProduct = (product: ShopProduct | null): product is ShopProduct => product !== null;

/**
 * The materials marketplace seller by seller: who sells near the buyer, and
 * what each of them sells. Public, and never an exact price or a contact
 * detail — those reach a seller's buyers only through an enquiry.
 */
export class ShopsService {
  constructor(private readonly repository: Repository) {}

  /** The sellers near this pincode, as cards with three products each. */
  async sellersNearby(query: Record<string, unknown>): Promise<NearbySellerList> {
    const pincode = requirePincode(query.pincode);
    const rows = await this.repository.listSellersNearby(pincode);

    return {
      items: rows.map((row) => ({
        id: row.id,
        businessName: row.businessName,
        productCount: row.productCount,
        categories: row.categories.map((category) => ({ slug: category.slug, name: category.name })),
        products: row.products.map(toShopProduct).filter(isProduct),
      })),
    };
  }

  /**
   * A seller's own page. Not found when the seller cannot sell to this
   * pincode, so a link shared from another town says so rather than listing
   * goods that cannot reach the buyer. No such seller at all has its own code,
   * so the website can answer a mistyped link with a 404 page.
   */
  async sellerShop(sellerId: string, query: Record<string, unknown>): Promise<SellerStorePage> {
    const pincode = requirePincode(query.pincode);
    const seller = UUID.test(sellerId) ? await this.repository.findSellerHere(sellerId, pincode) : null;
    if (!seller) {
      if (!UUID.test(sellerId) || !(await this.repository.sellerExists(sellerId))) {
        throw new NotFoundError('SELLER_NOT_FOUND', 'There is no such seller.');
      }
      throw new NotFoundError('SELLER_NOT_HERE', 'This seller does not deliver to your pincode.');
    }

    const category =
      typeof query.category === 'string' && query.category.trim() !== '' ? query.category.trim() : null;
    const page = wholeNumber(query.page, 1, 10_000, 'page');
    const limit = wholeNumber(query.limit, SHOP_PAGE_DEFAULT, SHOP_PAGE_MAX, 'limit');
    const shop = await this.repository.listSellerShop(seller.id, { category, page, limit });

    return {
      seller: {
        id: seller.id,
        businessName: seller.businessName,
        productCount: shop.categories.reduce((sum, row) => sum + row.productCount, 0),
        categories: shop.categories.map((row) => ({
          slug: row.slug,
          name: row.name,
          productCount: row.productCount,
        })),
      },
      items: shop.items.map(toShopProduct).filter(isProduct),
      total: shop.total,
      page,
      limit,
    };
  }

  /** Who near this pincode sells this product: names for the enquiry form, no prices. */
  async sellersStocking(skuCode: string, query: Record<string, unknown>): Promise<StockingSellerList> {
    const pincode = requirePincode(query.pincode);
    const rows = await this.repository.listSellersStocking(skuCode, pincode);
    // Money leaves as a number of paise; the bigint column arrives as one.
    return { items: rows.map((row) => ({ ...row, pricePaise: Number(row.pricePaise) })) };
  }

  /**
   * The options of the product this one belongs to, for the pickers. Options
   * are sorted the way a person reads sizes (8 mm before 10 mm), not by code.
   */
  async productOptions(skuCode: string): Promise<ProductOptions> {
    const group = await this.repository.findProductOptions(skuCode);
    if (group === null) return { group: null };
    const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
    const options = [...group.options].sort((a, b) => {
      for (const name of group.optionNames) {
        const order = collator.compare(a.values[name] ?? '', b.values[name] ?? '');
        if (order !== 0) return order;
      }
      return 0;
    });
    return { group: { ...group, options } };
  }
}
