import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { compareTitle, withPick } from './compareModel';
import { CompareSheet } from './CompareSheet';
import { useComparePicks } from './useCompare';

/** "Compare with other homes" on a property page: it picks this one, where there is room, and opens the choice. */
export function CompareEntry({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const { picks, isReady, setPicks } = useComparePicks();
  const [isOpen, setOpen] = useState(false);
  const title = compareTitle([listing]);
  const label =
    title === 'Compare homes' ? 'Compare with other homes' : 'Compare with other listings';

  const open = () => {
    if (!isReady) return;
    setPicks(withPick(picks, listing.listingCode));
    setOpen(true);
  };
  const compare = () => {
    setOpen(false);
    router.push('/properties/compare');
  };

  return (
    <View>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: c.page },
          pressed && styles.pressed,
        ]}
      >
        <Icon name="compare" size={24} color={c.ink} />
        <Text style={[textStyles.rowTitle, styles.words, { color: c.ink }]}>{label}</Text>
        <Icon name="chevronRight" size={18} color={c.muted} />
      </Pressable>
      <CompareSheet
        isVisible={isOpen}
        title={title}
        current={listing}
        onClose={() => setOpen(false)}
        onCompare={compare}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  words: { flex: 1 },
  pressed: { opacity: 0.75 },
});
