import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { Segmented } from '@/features/ui/Segmented';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { SIZE_GAP, SIZE_MIN, millimetres, optionChoices, optionFor, optionStyle, sizeColumns } from './sellerOffers';
import { useProductOptions } from './useMarketplace';

/** A bar's dot, drawn a little over one point to the millimetre. */
const DOT_PER_MM = 1.15;
const DOT_MAX = 30;

/**
 * Diameter, grade or pack. Each option is its own product page, so a choice
 * opens that page in place of this one.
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
  const choices = optionChoices(group);
  // As drawn, one short choice sits beside its name; anything longer is stacked under it, with more room.
  const isInline = choices.length === 1 && optionStyle(choices[0]?.values ?? []) === 'segmented';

  return (
    <View style={[styles.all, !isInline && styles.allStacked]}>
      {choices.map(({ name, values }) => {
        const chosen = current.values[name] ?? '';
        const choose = (value: string) => {
          if (value !== chosen) router.replace(`/material/${optionFor(group, current.values, name, value)}`);
        };
        return (
          <Choice key={name} name={name} values={values} chosen={chosen} style={optionStyle(values)} isInline={isInline} onChoose={choose} />
        );
      })}
    </View>
  );
}

interface ChoiceProps {
  name: string;
  values: string[];
  chosen: string;
  style: ReturnType<typeof optionStyle>;
  isInline: boolean;
  onChoose: (value: string) => void;
}

function Choice({ name, values, chosen, style, isInline, onChoose }: ChoiceProps) {
  const c = useColors();

  const control = () => {
    if (style === 'segmented') {
      return (
        <Segmented
          accessibilityLabel={name}
          options={values.map((value) => ({ id: value, label: value }))}
          selected={chosen}
          onSelect={onChoose}
        />
      );
    }
    if (style === 'sizes') return <Sizes name={name} values={values} chosen={chosen} onChoose={onChoose} />;
    return (
      <View style={styles.chips} role="group" accessibilityLabel={name}>
        {values.map((value) => (
          <Chip
            key={value}
            label={value}
            accessibilityLabel={`${name} ${value}`}
            isSelected={value === chosen}
            onPress={() => onChoose(value)}
          />
        ))}
      </View>
    );
  };

  return (
    <View style={isInline ? styles.inline : styles.stacked}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]} accessibilityRole="header">
        {isInline ? name : `${name}: ${chosen}`}
      </Text>
      <View style={isInline && styles.beside}>{control()}</View>
    </View>
  );
}

/** A tile per size, all of one width however many rows they take. */
function Sizes({ name, values, chosen, onChoose }: Pick<ChoiceProps, 'name' | 'values' | 'chosen' | 'onChoose'>) {
  const [rowWidth, setRowWidth] = useState(0);
  const width = rowWidth > 0 ? sizeColumns(rowWidth, values.length).width : SIZE_MIN;
  return (
    <View
      style={styles.sizes}
      role="group"
      accessibilityLabel={name}
      onLayout={({ nativeEvent }) => setRowWidth(nativeEvent.layout.width)}
    >
      {values.map((value) => (
        <Size key={value} name={name} value={value} width={width} isSelected={value === chosen} onPress={() => onChoose(value)} />
      ))}
    </View>
  );
}

interface SizeProps {
  name: string;
  value: string;
  width: number;
  isSelected: boolean;
  onPress: () => void;
}

function Size({ name, value, width, isSelected, onPress }: SizeProps) {
  const c = useColors();
  const dot = Math.min(DOT_MAX, Math.round((millimetres(value) ?? 0) * DOT_PER_MM));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name} ${value}`}
      accessibilityState={{ selected: isSelected }}
      style={({ pressed }) => [
        styles.size,
        { width, backgroundColor: isSelected ? c.ink : c.page, borderColor: isSelected ? c.ink : c.controlLine },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.dotRoom}>
        <View style={[styles.dot, { width: dot, height: dot, backgroundColor: isSelected ? c.materials : c.muted }]} />
      </View>
      <Text style={[textStyles.captionStrong, { color: isSelected ? c.onInk : c.ink }]}>{value}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  all: { marginTop: 16, gap: 18 },
  // As drawn: 20 above the first group, and 18 between the last and the button under it.
  allStacked: { marginTop: 20, marginBottom: 2 },
  stacked: { gap: 10 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  beside: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sizes: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZE_GAP },
  size: {
    minHeight: 84,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingBottom: 10,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  dotRoom: { flexGrow: 1, justifyContent: 'flex-end' },
  dot: { borderRadius: radius.pill },
  pressed: { transform: [{ scale: 0.97 }] },
});
