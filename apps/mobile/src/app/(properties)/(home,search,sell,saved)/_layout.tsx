import { Stack } from 'expo-router';
import { sideSafeScreenLayout } from '@/features/navigation/sideSafeScreenLayout';
import { useStackScreenOptions } from '@/features/navigation/useStackScreenOptions';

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
  const options = useStackScreenOptions();
  return (
    <Stack screenOptions={options} screenLayout={sideSafeScreenLayout}>
      {segment === '(home)' ? <Stack.Screen name="index" options={{ title: 'Home', headerShown: false }} /> : null}
      {segment === '(sell)' ? (
        <Stack.Screen name="sell/index" options={{ title: 'Sell', headerLargeTitleEnabled: true }} />
      ) : null}
      {segment === '(sell)' ? <Stack.Screen name="sell/leads" options={{ title: 'Leads' }} /> : null}
      {segment === '(sell)' ? <Stack.Screen name="sell/listings" options={{ title: 'My listings' }} /> : null}
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
    </Stack>
  );
}
