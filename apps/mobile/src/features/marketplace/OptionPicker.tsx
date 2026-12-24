import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { optionChoices, optionFor } from './sellerOffers';
import { useProductOptions } from './useMarketplace';

/**
 * Diameter, grade or pack, a row of chips for each. Each option is its own
 * product page, so a choice opens that page in place of this one.
 *
 * Shows nothing for a product with no options, while they load, or if they
 * cannot be loaded: the page works without it, and does not jump for a picker
 * it does not have.
 */
export function OptionPicker({ skuCode }: { skuCode: string }) {
  const { data } = useProductOptions(skuCode);
  const group = data?.group;
  const current = group?.options.find((option) => option.skuCode === skuCode);
  if (!group || !current || group.options.length < 2) return null;

  return optionChoices(group).map(({ name, values }) => (
    <View key={name} style={styles.group}>
      <SectionTitle title={name} variant="heading" />
      <View style={styles.chips} role="group" accessibilityLabel={name}>
        {values.map((value) => {
          const isSelected = current.values[name] === value;
          return (
            <Chip
              key={value}
              label={value}
              accessibilityLabel={`${name} ${value}`}
              isSelected={isSelected}
              onPress={() => {
                if (!isSelected) router.replace(`/material/${optionFor(group, current.values, name, value)}`);
              }}
            />
          );
        })}
      </View>
    </View>
  ));
}

const styles = StyleSheet.create({
  group: { marginTop: 44 },
  chips: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
