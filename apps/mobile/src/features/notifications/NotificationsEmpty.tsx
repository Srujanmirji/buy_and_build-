import { router, useSegments } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { SECTION_HOME } from '@/features/navigation/sections';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon, type IconName } from '@/features/ui/Icon';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { homeMethod } from './inbox';

const WHAT_COMES: readonly { icon: IconName; words: string }[] = [
  ...(MATERIALS_ORDERING ? [{ icon: 'box' as const, words: 'Order updates' }] : []),
  { icon: 'user', words: 'Enquiries about your listings' },
  { icon: 'tag', words: 'Listing reviews' },
];

/** No notifications yet: what will arrive here, and somewhere to go meanwhile. */
export function NotificationsEmpty() {
  const c = useColors();
  const segments: readonly string[] = useSegments();
  return (
    <View style={styles.edges}>
      <HousePanel tone="properties" icon="bell" hasLargeIcon title="No notifications yet" message="These will appear here.">
        <View style={[styles.list, { backgroundColor: c.page }]}>
          {WHAT_COMES.map(({ icon, words }, at) => (
            <View key={words} style={[styles.row, at > 0 && [styles.divided, { borderTopColor: c.line }]]}>
              <View style={[styles.plate, { backgroundColor: c.properties }]}>
                <Icon name={icon} size={20} color={c.ink} />
              </View>
              <Text style={[textStyles.label, styles.words, { color: c.ink }]}>{words}</Text>
            </View>
          ))}
        </View>
        <Button label="Browse homes" onPress={() => router[homeMethod(segments)](SECTION_HOME.properties)} />
      </HousePanel>
    </View>
  );
}

const styles = StyleSheet.create({
  edges: { paddingTop: 20, paddingHorizontal: pageEdge },
  // Far enough under the words for the list to sit where the board draws it.
  list: { marginTop: 70, marginBottom: 10, paddingHorizontal: 14, paddingVertical: 4, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  divided: { borderTopWidth: 1 },
  plate: { width: 40, height: 40, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
});
