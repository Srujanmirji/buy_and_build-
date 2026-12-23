import { TabStack } from '@/features/navigation/TabStack';

/**
 * One stack per Materials tab. `material/[code]` and `shop/[id]` live in `(shop)`
 * alone: as shared routes their links resolved into `(cart)`, which is hidden
 * while materials take enquiries, and a hidden tab's routes can't open.
 */
export const unstable_settings = {
  shop: { anchor: 'materials' },
  categories: { anchor: 'categories' },
  cart: { anchor: 'cart' },
  orders: { anchor: 'orders/index' },
};

export default function MaterialsTabStack({ segment }: { segment: string }) {
  return <TabStack anchor={unstable_settings[segment.slice(1, -1) as keyof typeof unstable_settings].anchor} />;
}
