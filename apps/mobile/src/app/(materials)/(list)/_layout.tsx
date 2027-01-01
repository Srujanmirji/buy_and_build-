import { TabStack } from '@/features/navigation/TabStack';

/** The List tab's own stack, apart from the folder that holds the cart. */
export const unstable_settings = { anchor: 'material-list' };

export default function ListStack() {
  return <TabStack anchor={unstable_settings.anchor} />;
}
