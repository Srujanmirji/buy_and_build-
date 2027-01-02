import { cardPrice, heroCard, sellersNote } from '../marketplace/productWords.ts';
import type { Sku } from '@buybuild/contracts/types';
import { groupByProduct, mergeOptions, type ShelfCard } from './grouping.ts';

export type ShelfLayoutRow =
  | { kind: 'lead'; card: ShelfCard }
  | { kind: 'pair'; cards: ShelfCard[] }
  | { kind: 'row'; card: ShelfCard };

/** Neither a picture nor a price: drawn as a slim row. */
const isBare = (card: ShelfCard) => !card.priceRange && !card.group.product.imageUrl;

/**
 * The results as drawn: a large card, then two to a row, and a row for each bare
 * product. A bare one waits for a half-filled pair, and order is otherwise kept,
 * so a next page only adds at the end.
 */
export function shelfLayout(cards: readonly ShelfCard[]): ShelfLayoutRow[] {
  const rows: ShelfLayoutRow[] = [];
  let pair: ShelfCard[] = [];
  let waiting: ShelfLayoutRow[] = [];
  let hasLead = false;
  const flush = () => {
    if (pair.length > 0) rows.push({ kind: 'pair', cards: pair });
    rows.push(...waiting);
    pair = [];
    waiting = [];
  };
  for (const card of cards) {
    if (isBare(card)) {
      (pair.length > 0 ? waiting : rows).push({ kind: 'row', card });
    } else if (!hasLead) {
      rows.push({ kind: 'lead', card });
      hasLead = true;
    } else {
      pair.push(card);
      if (pair.length === 2) flush();
    }
  }
  flush();
  return rows;
}

interface Search {
  q: string;
  /** The chosen category's name. */
  category: string | null;
  pincode: string | null;
}

export function searchTitle({ q, category, pincode }: Search): { title: string; subtitle?: string } {
  if (q) {
    const words = q.charAt(0).toUpperCase() + q.slice(1);
    if (category) return { title: `${words} in ${category}` };
    return { title: pincode ? `${words} near ${pincode}` : words };
  }
  return { title: category ?? 'Materials', subtitle: pincode ? `Near ${pincode}` : undefined };
}

/** Someone near sells it but has named no price. `sellerCount` counts only the priced ones. */
const hasUnpricedSeller = ({ group }: ShelfCard) => group.offers.some((offer) => offer.sellerId && offer.pricePaise === null);

/**
 * A card's price line. Without a pincode nobody has looked for sellers, so there
 * is no price to state; and "on request" is only for a product someone there has.
 */
export function shelfPrice(card: ShelfCard, pincode: string | null): { price?: string; caption?: string } {
  if (pincode === null) return {};
  if (card.priceRange) return cardPrice(card);
  return hasUnpricedSeller(card) ? { price: 'Price on request' } : {};
}

/** Our own price with no seller behind it, which must not pass for a shop's. */
export const isEstimate = ({ priceRange, group }: ShelfCard) => Boolean(priceRange) && group.sellerCount === 0;

/** The first few to show on the home: the ones with a price first, otherwise in the shelf's order. */
export function pricedFirst(cards: readonly ShelfCard[], count: number): ShelfCard[] {
  return [...cards].sort((a, b) => Number(!a.priceRange) - Number(!b.priceRange)).slice(0, count);
}

/** A few more from a product's own category, without the product or its other sizes. */
export function relatedCards(rows: readonly Sku[], product: Sku, count: number): ShelfCard[] {
  const others = rows.filter(
    (row) => row.id !== product.id && (!product.group || row.group?.id !== product.group.id),
  );
  return pricedFirst(mergeOptions(groupByProduct(others)), count);
}

/** One material that is not cement: steel, else another with a picture. */
function leadCard(cards: readonly ShelfCard[]): ShelfCard | null {
  const others = cards.filter((card) => card.group.product.category !== 'cement');
  const hasPhoto = (card: ShelfCard) => Boolean(card.group.product.imageUrl);
  const steel = others.filter((card) => card.group.product.category === 'steel');
  return heroCard(steel, hasPhoto) ?? heroCard(others, hasPhoto) ?? others[0] ?? null;
}

const YARD_SHOWN = 3;

/** The prices at the top of the home: two cements and one other material, then whatever fills three rows. */
export function yardCards(cement: readonly ShelfCard[], cards: readonly ShelfCard[]): ShelfCard[] {
  const lead = leadCard(cards);
  const picked = [...pricedFirst(cement, 2), ...(lead ? [lead] : []), ...pricedFirst(cards, YARD_SHOWN * 2)];
  const code = (card: ShelfCard) => card.group.product.skuCode;
  return picked.filter((card, index) => picked.findIndex((each) => code(each) === code(card)) === index).slice(0, YARD_SHOWN);
}

/** The line under a price. Without a pincode nobody has looked for sellers, so none is said to be missing. */
export function shelfNote(card: ShelfCard, pincode: string | null, withOptions: boolean): string | undefined {
  const { group, moreOptions } = card;
  const options = withOptions && moreOptions > 0 ? `${moreOptions + 1} options` : undefined;
  const isUnpriced = group.offerCount === 0 && hasUnpricedSeller(card);
  const sellers = pincode === null || isUnpriced ? undefined : sellersNote(group);
  return [options, sellers].filter(Boolean).join(', ') || undefined;
}

/** The words of a search that found nothing, to try one at a time. Numbers and short words would match nearly anything. */
export function singleWords(q: string): string[] {
  return [...new Set(q.toLowerCase().split(/\s+/))].filter((word) => /^[\p{L}\p{M}]{3,}$/u.test(word)).slice(0, 4);
}
