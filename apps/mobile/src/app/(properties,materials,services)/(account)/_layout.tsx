import { Stack } from 'expo-router';
import { TabStack } from '@/features/navigation/TabStack';

/**
 * Account is the same screen in every section (DESIGN.md), so this one stack
 * is shared by all three tab bars, with a large title on iPhone.
 */
export const unstable_settings = { anchor: 'account' };

export default function AccountStack() {
  return (
    <TabStack anchor={unstable_settings.anchor}>
      <Stack.Screen name="account" options={{ title: 'Account', headerLargeTitleEnabled: true }} />
      <Stack.Screen name="inbox" options={{ title: 'Notifications' }} />
      <Stack.Screen name="premium" options={{ title: 'Premium' }} />
    </TabStack>
  );
}
