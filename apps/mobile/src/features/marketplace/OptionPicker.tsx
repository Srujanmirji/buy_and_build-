import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Sku } from '@buybuild/contracts/types';
import { colors, fonts, radius } from '@/lib/theme';
import { optionChoices, optionFor } from './sellerOffers';
import { useProductOptions } from './useMarketplace';

/**
 * Diameter, grade or pack, a row of choices for each, as on the website. Each
 * option is its own product page, so a choice opens that page in place of
 * this one.
 *
 * Shows nothing for a product with no options, while they load, or if they
 * cannot be loaded: the page works without it, and does not jump for a picker
 * it does not have.
 */
export function OptionPicker({ skuCode, catalogue }: { skuCode: string; catalogue: readonly Sku[] }) {
  const { data } = useProductOptions(skuCode);
  const group = data?.group;
  const current = group?.options.find((option) => option.skuCode === skuCode);
  if (!group || !current || group.options.length < 2) return null;

  // The catalogue knows each option's page by product id.
  const idOf = (code: string) => catalogue.find((row) => row.skuCode === code)?.id;

  return (
    <View style={styles.picker}>
      {optionChoices(group).map(({ name, values }) => (
        <View key={name} style={styles.row}>
          <Text style={styles.label}>
            {name}: <Text style={styles.current}>{current.values[name]}</Text>
          </Text>
          <View style={styles.chips}>
            {values.map((value) => {
              const isSelected = current.values[name] === value;
              const target = idOf(optionFor(group, current.values, name, value));
              return (
                <Pressable
                  key={value}
                  disabled={isSelected || !target}
                  onPress={() => target && router.replace(`/material/${target}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${name} ${value}`}
                  accessibilityState={{ selected: isSelected, disabled: !isSelected && !target }}
                  style={[styles.chip, isSelected && styles.chipSelected, !isSelected && !target && styles.chipOff]}
                >
                  <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>{value}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: 12, marginTop: 10 },
  row: { gap: 6 },
  label: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  current: { color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipOff: { opacity: 0.4 },
  chipText: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  chipTextSelected: { color: colors.page },
});
