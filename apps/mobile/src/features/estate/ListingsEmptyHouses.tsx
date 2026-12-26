import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { LinkRows } from './SellParts';

/** The two faces of My listings with nothing to list (boards ListingsEmpty, ListingsNoMatch). */

/** Nothing posted at all: a dashed place for the first one, and the way to post. */
export function NothingPosted({ onPost }: { onPost: () => void }) {
  const c = useColors();
  return (
    <View style={styles.page}>
      <View style={[styles.place, { borderColor: c.controlLine }]}>
        <HousePanel icon="home" title="Nothing posted yet" message="Post a home, shop, office or plot. It will show here with how many people asked.">
          <Button label="Post a property" onPress={onPost} />
        </HousePanel>
      </View>
      <LinkRows
        rows={[{ icon: 'people', title: 'See what buyers want', value: 'Opens once your listing is live and checked', onPress: () => router.push('/requirements/board') }]}
      />
    </View>
  );
}

/** A filter with nothing in it: what it means, and Show all. */
export function NoneInFilter({ title, message, onShowAll, children }: { title: string; message: string; onShowAll: () => void; children?: React.ReactNode }) {
  return (
    <View style={styles.page}>
      <HousePanel icon="key" title={title} message={message}>
        <Button label="Show all" onPress={onShowAll} />
      </HousePanel>
      {children ? (
        <>
          <SectionTitle title="Found someone already?" />
          {children}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 20 },
  place: { padding: 14, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.card, borderCurve: 'continuous' },
});
