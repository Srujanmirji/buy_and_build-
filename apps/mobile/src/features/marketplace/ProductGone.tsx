import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { homeTiles } from '@/features/catalogue/categoryList';
import { GroupTiles } from '@/features/catalogue/GroupTiles';
import { openMaterialSearch } from '@/features/catalogue/openMaterialSearch';
import { useCategories } from '@/features/catalogue/useCatalogue';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { PlainBag } from '@/features/ui/PlainBag';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { MATERIALS_ORDERING } from './materialsOrdering';

const BAG = 118 * scale;
const GROUPS = 3;

/** A product that left the catalogue: its place between two bags, empty, and the ways back to the rest. */
export function ProductGone() {
  const c = useColors();
  const groups = homeTiles(useCategories().data ?? []).slice(0, GROUPS);
  return (
    <View>
      <ScreenHeader leading="back" title="Product" />
      <View style={[styles.shelf, { backgroundColor: c.tint }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <PlainBag width={BAG} />
        <View style={[styles.gap, { borderColor: c.accent }]}>
          <Icon name="help" size={34} color={c.accent} />
        </View>
        <PlainBag width={BAG} />
      </View>
      <View style={styles.page}>
        <View style={styles.words}>
          <Text style={[textStyles.title, styles.centre, { color: c.ink }]} accessibilityRole="header">
            This one is off the shelf
          </Text>
          <Text style={[textStyles.body, styles.centre, { color: c.muted }]}>This product is no longer in the catalogue.</Text>
        </View>
        <View style={styles.buttons}>
          <Button label="See all materials" onPress={() => router.dismissTo('/materials')} />
          {MATERIALS_ORDERING ? <Button label="Open orders" variant="secondary" onPress={() => router.navigate('/orders')} /> : null}
        </View>
        {groups.length > 0 ? (
          <>
            <SectionTitle title="Look in a group" />
            <GroupTiles groups={groups} onOpen={(category) => openMaterialSearch('shop', { category })} />
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: {
    height: 238 * scale,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
    overflow: 'hidden',
  },
  gap: { width: 104 * scale, height: 148 * scale, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderRadius: radius.control },
  page: { paddingHorizontal: pageEdge, paddingTop: 24, gap: 12 },
  words: { gap: 8 },
  centre: { textAlign: 'center' },
  buttons: { marginTop: 8, marginBottom: 12, gap: 10 },
});
