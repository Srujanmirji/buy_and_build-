import { Stack } from 'expo-router';
import { sideSafeScreenLayout } from '@/features/navigation/sideSafeScreenLayout';
import { useStackScreenOptions } from '@/features/navigation/useStackScreenOptions';

/**
 * One stack per Materials tab, so product details keep the Materials tab bar
 * (DESIGN.md decision log, section tabs). `material/[id]` lives in every tab.
 */
export const unstable_settings = {
  shop: { anchor: 'materials' },
  categories: { anchor: 'categories' },
  cart: { anchor: 'cart' },
  orders: { anchor: 'orders/index' },
};

export default function MaterialsTabStack() {
  return <Stack screenOptions={useStackScreenOptions()} screenLayout={sideSafeScreenLayout} />;
}
