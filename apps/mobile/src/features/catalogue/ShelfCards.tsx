import { router } from 'expo-router';
import { canEnquire } from '@/features/marketplace/enquiry';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { ProductRow, ProductTile, type ProductTileProps } from '@/features/marketplace/ProductTile';
import { useListButton } from '@/features/marketplace/useMaterialList';
import type { ShelfCard } from './grouping';
import { shelfNote, shelfPrice } from './shelfLayout';

export interface ShelfCardProps {
  card: ShelfCard;
  pincode: string | null;
}

export const openCard = (card: ShelfCard) => router.push(`/material/${card.group.product.skuCode}`);

/** "Add to list", unless no shop near the buyer has it. A card that stands for several sizes asks which first. */
export function useCardAction({ card, pincode }: ShelfCardProps): ProductTileProps['action'] {
  const listButton = useListButton();
  const { product, sellerCount } = card.group;
  if (MATERIALS_ORDERING || !canEnquire(pincode, sellerCount)) return undefined;
  if (card.moreOptions > 0) {
    return { label: 'Choose a size', accessibilityLabel: `Choose a size of ${card.name}`, onPress: () => openCard(card) };
  }
  return listButton(product.skuCode, card.name);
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
  };
}

/** The first result, and any with neither picture nor price: the full width. */
export function ShelfWide(props: ShelfCardProps) {
  return <ProductRow {...shown(props, true)} action={useCardAction(props)} />;
}

/** Half a row. */
export function ShelfTile(props: ShelfCardProps) {
  return <ProductTile {...shown(props, false)} action={useCardAction(props)} />;
}
