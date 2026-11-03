import { StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { colors, fonts } from '@/lib/theme';
import { listingSpecs } from './listingDisplay';

/**
 * The website card's fact grid: two columns, an icon, a small label and the
 * value. A fact the poster left out shows a dash, read aloud as "Not stated".
 */
export function SpecGrid({ listing }: { listing: PublicListing }) {
  return (
    <View style={styles.grid}>
      {listingSpecs(listing).map((spec) => (
        <View key={spec.label} style={styles.cell} accessible accessibilityLabel={`${spec.label}: ${spec.value ?? 'Not stated'}`}>
          <Icon name={spec.icon} size={22} />
          <View style={styles.words}>
            <Text style={styles.label}>{spec.label}</Text>
            <Text style={styles.value} numberOfLines={2}>
              {spec.value ?? '—'}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  cell: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 8 },
  words: { flex: 1 },
  label: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  value: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink },
});
