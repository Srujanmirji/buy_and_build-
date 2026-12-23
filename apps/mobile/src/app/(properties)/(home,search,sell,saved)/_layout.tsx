import { Stack } from 'expo-router';
import { TabStack } from '@/features/navigation/TabStack';

/**
 * One stack per Properties tab. A home opened from Search, Saved or Sell is
 * pushed inside that tab, so the tab stays selected and the tab bar stays on
 * screen (DESIGN.md, Navigation; screen 5). `properties/[code]` lives in all
 * four, and Expo Router picks the copy in the tab you are in.
 */
export const unstable_settings = {
  home: { anchor: 'index' },
  search: { anchor: 'properties' },
  sell: { anchor: 'sell/index' },
  saved: { anchor: 'saved' },
};

export default function PropertiesTabStack({ segment }: { segment: string }) {
  const tab = segment.slice(1, -1) as keyof typeof unstable_settings;
  return (
    <TabStack anchor={unstable_settings[tab].anchor}>
      {tab === 'home' ? <Stack.Screen name="index" options={{ title: 'Home', headerShown: false }} /> : null}
      {tab === 'sell' ? <Stack.Screen name="sell/index" options={{ title: 'Sell', headerLargeTitleEnabled: true }} /> : null}
      {tab === 'sell' ? <Stack.Screen name="sell/leads" options={{ title: 'Leads' }} /> : null}
      {tab === 'sell' ? <Stack.Screen name="sell/listings" options={{ title: 'My listings' }} /> : null}
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
    </TabStack>
  );
}
