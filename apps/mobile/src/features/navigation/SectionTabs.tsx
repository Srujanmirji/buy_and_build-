import { StyleSheet, useWindowDimensions } from 'react-native';
import { Stack, type Href } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '@/features/cart/cartStore';
import { useMaterialList } from '@/features/marketplace/useMaterialList';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { FreshOnTextSize } from '@/features/ui/FreshOnTextSize';
import { swipeBackLimit } from './barMetrics';
import { FloatingTabBar } from './FloatingTabBar';
import { SectionTabsNative } from './SectionTabsNative';
import type { SectionId } from './sections';
import { USE_SYSTEM_TAB_BAR, visibleTabs } from './tabs';

/** Expo Router's headless tabs under the design's own bar (docs.expo.dev/router/advanced/custom-tabs). */
function DrawnTabs({ section }: { section: SectionId }) {
  const { count } = useCart();
  const { list } = useMaterialList();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabs = visibleTabs(section, { isOrdering: MATERIALS_ORDERING });

  return (
    // As the system bar does it: Back from another tab's first screen returns to Home, then leaves.
    <Tabs options={{ backBehavior: 'initialRoute' }}>
      {/* iOS 26 goes back from a swipe anywhere, and took a finger sliding along the bar for one. */}
      <Stack.Screen
        options={{ gestureResponseDistance: { bottom: swipeBackLimit(height, insets.bottom) } }}
      />
      <TabSlot />
      <FreshOnTextSize>
        <FloatingTabBar tabs={tabs} badges={{ '(cart)': count, '(list)': list.items.length }} />
      </FreshOnTextSize>
      {/* This list makes the routes, from its own children only, so it is kept apart from the drawn bar. */}
      <TabList style={styles.routes}>
        {tabs.map((tab) => (
          <TabTrigger key={tab.name} name={tab.name} href={tab.href as Href} />
        ))}
      </TabList>
    </Tabs>
  );
}

/** The tab bar of one section. */
export function SectionTabs({ section }: { section: SectionId }) {
  return USE_SYSTEM_TAB_BAR ? <SectionTabsNative section={section} /> : <DrawnTabs section={section} />;
}

const styles = StyleSheet.create({
  routes: { display: 'none' },
});
