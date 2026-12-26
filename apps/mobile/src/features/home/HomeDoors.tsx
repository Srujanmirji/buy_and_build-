import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArchPhoto } from '@/features/ui/ArchPhoto';
import type { IconName } from '@/features/ui/Icon';
import { PICTURES } from '@/features/ui/pictures';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, scale, textStyles, tileLabelMaxScale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { HOME_DEALS, type HomeDeal } from './homeDeals';

const DOOR: Record<HomeDeal, { photo: number | null; icon: IconName }> = {
  buy: { photo: PICTURES.apartment, icon: 'home' },
  rent: { photo: PICTURES.villa, icon: 'key' },
  pg: { photo: PICTURES.pg, icon: 'bed' },
  projects: { photo: PICTURES.plot, icon: 'building' },
  commercial: { photo: PICTURES.commercial_office, icon: 'shop' },
};

/** Buy, Rent, PG and the rest, each behind its own arched door. */
export function HomeDoors({ onDeal }: { onDeal: (deal: HomeDeal) => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  return (
    <View style={styles.section}>
      <View style={sides}>
        <SectionTitle title="Pick your door" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, sides]}>
        {HOME_DEALS.map(({ id, label }) => (
          <Pressable
            key={id}
            onPress={() => onDeal(id)}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <ArchPhoto photo={DOOR[id].photo} icon={DOOR[id].icon} width={86 * scale} height={104 * scale} />
            <Text style={[textStyles.label, styles.label, { color: c.ink }]} maxFontSizeMultiplier={tileLabelMaxScale}>
              {label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 20 },
  row: { gap: 10, paddingTop: 10 },
  label: { marginTop: 6, textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
