import { router, useSegments } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { SECTION_HOME } from '@/features/navigation/sections';
import { InfoRow } from '@/features/reveals/CardParts';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import type { IconName } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { homeMethod } from './inbox';

const WHAT_COMES: readonly { icon: IconName; title: string; note: string }[] = [
  { icon: 'people', title: 'People asking about your listing', note: 'Calls and messages' },
  { icon: 'check', title: 'Your listing being checked', note: 'When it goes live' },
  ...(MATERIALS_ORDERING
    ? [{ icon: 'lorry' as const, title: 'Your orders', note: 'From the shop to your site' }]
    : []),
  { icon: 'search', title: 'New homes for you', note: 'When you save a search' },
];

/** No notifications yet: what will arrive here, and somewhere to go meanwhile. */
export function NotificationsEmpty() {
  const c = useColors();
  const segments: readonly string[] = useSegments();
  return (
    <View style={styles.edges}>
      <HousePanel
        icon="bell"
        title="All quiet for now"
        message={`When there is news about your ${MATERIALS_ORDERING ? 'homes or orders' : 'homes'}, you will find it here.`}
      >
        <Button
          label="Browse homes"
          onPress={() => router[homeMethod(segments)](SECTION_HOME.properties)}
        />
      </HousePanel>
      <SectionTitle title="What you will hear about" />
      <View style={[styles.list, { backgroundColor: c.page }]}>
        {WHAT_COMES.map((row) => (
          <InfoRow key={row.title} {...row} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  edges: { paddingTop: 16, paddingHorizontal: pageEdge, gap: 12 },
  list: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: radius.card, borderCurve: 'continuous' },
});
