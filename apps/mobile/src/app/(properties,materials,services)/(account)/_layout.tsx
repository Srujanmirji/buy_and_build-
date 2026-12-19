import { Stack } from 'expo-router';
import { sideSafeScreenLayout } from '@/features/navigation/sideSafeScreenLayout';
import { useStackScreenOptions } from '@/features/navigation/useStackScreenOptions';

/**
 * Account is the same screen in every section (DESIGN.md), so this one stack
 * is shared by all three tab bars, with a large title on iPhone.
 */
export const unstable_settings = { anchor: 'account' };

export default function AccountStack() {
  return (
    <Stack screenOptions={useStackScreenOptions()} screenLayout={sideSafeScreenLayout}>
      <Stack.Screen name="account" options={{ title: 'Account', headerLargeTitleEnabled: true }} />
      <Stack.Screen name="premium" options={{ title: 'Premium' }} />
    </Stack>
  );
}
