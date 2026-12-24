import { TabStack } from '@/features/navigation/TabStack';

/**
 * One stack per Materials tab. A product's and a seller's own pages are not in
 * here: they open over the tabs, from the root stack (DESIGN.md, Navigation).
 */
export const unstable_settings = {
  shop: { anchor: 'materials' },
  categories: { anchor: 'categories' },
  find: { anchor: 'material-search' },
  cart: { anchor: 'cart' },
  orders: { anchor: 'orders/index' },
};

export default function MaterialsTabStack({ segment }: { segment: string }) {
  return <TabStack anchor={unstable_settings[segment.slice(1, -1) as keyof typeof unstable_settings].anchor} />;
}
