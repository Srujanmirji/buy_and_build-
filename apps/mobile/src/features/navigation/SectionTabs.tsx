import { StyleSheet } from 'react-native';
import type { Href } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { useCart } from '@/features/cart/cartStore';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { FreshOnTextSize } from '@/features/ui/FreshOnTextSize';
import { FloatingTabBar } from './FloatingTabBar';
import { SectionTabsNative } from './SectionTabsNative';
import type { SectionId } from './sections';
import { USE_SYSTEM_TAB_BAR, visibleTabs } from './tabs';

/** Expo Router's headless tabs under the design's own bar (docs.expo.dev/router/advanced/custom-tabs). */
function DrawnTabs({ section }: { section: SectionId }) {
  const { count } = useCart();
  const tabs = visibleTabs(section, { isOrdering: MATERIALS_ORDERING });

  return (
    // As the system bar does it: Back from another tab's first screen returns to Home, then leaves.
    <Tabs options={{ backBehavior: 'initialRoute' }}>
      <TabSlot />
      <FreshOnTextSize>
        <FloatingTabBar tabs={tabs} badges={{ '(cart)': count }} />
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
