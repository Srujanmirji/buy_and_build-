import { Stack } from 'expo-router';
import { sideSafeScreenLayout } from '@/features/navigation/sideSafeScreenLayout';
import { useStackScreenOptions } from '@/features/navigation/useStackScreenOptions';

/** One stack per Services tab, so a pro's profile keeps the Services tab bar. */
export const unstable_settings = {
  pros: { anchor: 'services' },
  find: { anchor: 'services/search' },
  interests: { anchor: 'interests' },
};

export default function ServicesTabStack() {
  return <Stack screenOptions={useStackScreenOptions()} screenLayout={sideSafeScreenLayout} />;
}
