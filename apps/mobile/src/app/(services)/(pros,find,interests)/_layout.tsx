import { TabStack } from '@/features/navigation/TabStack';

/** One stack per Services tab, so a pro's profile keeps the Services tab bar. */
export const unstable_settings = {
  pros: { anchor: 'services' },
  find: { anchor: 'services/search' },
  interests: { anchor: 'interests' },
};

export default function ServicesTabStack({ segment }: { segment: string }) {
  return <TabStack anchor={unstable_settings[segment.slice(1, -1) as keyof typeof unstable_settings].anchor} />;
}
