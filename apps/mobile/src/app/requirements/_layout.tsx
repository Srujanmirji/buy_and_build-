import { Stack } from 'expo-router';
import { sideSafeScreenLayout } from '@/features/navigation/sideSafeScreenLayout';
import { useStackScreenOptions } from '@/features/navigation/useStackScreenOptions';

/**
 * Buyer requirements: the buyer's own list, the board for people who can
 * answer, and the form. One stack over the tabs, reached from Account (mine,
 * post) and Sell (the board); see DESIGN.md, 2026-12-18.
 */
export default function RequirementsStack() {
  const options = useStackScreenOptions();
  return (
    // Each screen draws its own header.
    <Stack screenOptions={{ ...options, headerShown: false }} screenLayout={sideSafeScreenLayout}>
      <Stack.Screen name="index" options={{ title: 'My requirements' }} />
      <Stack.Screen name="board" options={{ title: 'Buyer requirements' }} />
      <Stack.Screen name="answers" options={{ title: 'Buyers who answered you' }} />
      <Stack.Screen name="form" options={{ title: 'Post what you are looking for' }} />
    </Stack>
  );
}
