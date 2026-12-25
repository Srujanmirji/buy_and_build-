import { Stack } from 'expo-router';
import { TabStack } from '@/features/navigation/TabStack';

/**
 * Account is the same screen in every section (DESIGN.md), so this one stack
 * is shared by all three tab bars. Account draws its own title; the inbox keeps
 * a header until it draws, so Back is there while the sign-in is checked.
 * `my-leads`, `my-listings`, `my-enquiries`, `my-interests` and `my-messages`
 * are lists that also live elsewhere, here so that Back from them returns to Account (`ownListPath`).
 */
export const unstable_settings = { anchor: 'account' };

export default function AccountStack() {
  return (
    <TabStack anchor={unstable_settings.anchor}>
      <Stack.Screen name="account" options={{ title: 'Account', headerShown: false }} />
      <Stack.Screen name="inbox" options={{ title: 'Notifications' }} />
    </TabStack>
  );
}
