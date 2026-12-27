import { router } from 'expo-router';
import { canEnquire, type EnquireTarget } from '@/features/marketplace/enquiry';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { ProductRow, ProductTile, type ProductTileProps } from '@/features/marketplace/ProductTile';
import type { ShelfCard } from './grouping';
import { shelfNote, shelfPrice } from './shelfLayout';

export interface ShelfCardProps {
  card: ShelfCard;
  pincode: string | null;
  onEnquire: (target: EnquireTarget) => void;
}

export const openCard = (card: ShelfCard) => router.push(`/material/${card.group.product.skuCode}`);

/** "Enquire", unless no shop near the buyer has it. The sheet names the exact size, also on a card that stands for several. */
export function enquireAction({ card, pincode, onEnquire }: ShelfCardProps): ProductTileProps['action'] {
  const { product, sellerCount } = card.group;
  if (MATERIALS_ORDERING || !canEnquire(pincode, sellerCount)) return undefined;
  return {
    label: 'Enquire',
    accessibilityLabel: `Enquire about ${card.name}`,
    onPress: () => onEnquire({ product: { skuCode: product.skuCode, name: product.name, unit: product.unit, category: product.category, imageUrl: product.imageUrl } }),
  };
}

function shown(props: ShelfCardProps, withOptions: boolean): ProductTileProps {
  const { card, pincode } = props;
  const { category, imageUrl } = card.group.product;
  return {
    category,
    imageUrl,
    name: card.name,
    detail: shelfNote(card, pincode, withOptions),
    ...shelfPrice(card, pincode),
    isLocked: pincode === null,
    onPress: () => openCard(card),
    action: enquireAction(props),
  };
}

/** The first result, and any with neither picture nor price: the full width. */
export const ShelfWide = (props: ShelfCardProps) => <ProductRow {...shown(props, true)} />;

/** Half a row. */
export const ShelfTile = (props: ShelfCardProps) => <ProductTile {...shown(props, false)} />;
