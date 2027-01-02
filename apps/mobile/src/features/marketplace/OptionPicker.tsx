import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import {
  SIZE_GAP,
  SIZE_MIN,
  areSizes,
  isExactly,
  millimetres,
  optionChoices,
  optionFor,
  sizeColumns,
} from './sellerOffers';
import { unbroken } from './productWords';
import { useProductOptions } from './useMarketplace';

/** A bar's dot, drawn a little over one point to the millimetre. */
const DOT_PER_MM = 1.15;
const DOT_MAX = 30;

const spoken = (name: string, value: string, isAvailable: boolean) =>
  `${name} ${value}${isAvailable ? '' : ', not with this choice: opens the nearest'}`;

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
  if (choices.length === 0) return null;

  return (
    <OverlapCard>
      <View style={styles.all}>
        {choices.map(({ name, values }) => {
          const chosen = current.values[name] ?? '';
          const choose = (value: string) => {
            if (value !== chosen)
              router.replace(`/material/${optionFor(group, current.values, name, value)}`);
          };
          return (
            <Choice
              key={name}
              name={name}
              values={values}
              chosen={chosen}
              isAvailable={(value) => isExactly(group, current.values, name, value)}
              onChoose={choose}
            />
          );
        })}
      </View>
    </OverlapCard>
  );
}

interface ChoiceProps {
  name: string;
  values: string[];
  chosen: string;
  /** Whether it comes with what is chosen for the other options. */
  isAvailable: (value: string) => boolean;
  onChoose: (value: string) => void;
}

function Choice(props: ChoiceProps) {
  const c = useColors();
  const { name, values, chosen, isAvailable, onChoose } = props;
  return (
    <View style={styles.choice}>
      <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
        {/* A chosen chip has a tick. A chosen size tile has only a faint colour, so it is named here. */}
        {areSizes(values) ? unbroken(`${name}: ${chosen}`) : name}
      </Text>
      {areSizes(values) ? (
        <Sizes {...props} />
      ) : (
        <View style={styles.chips} role="group" accessibilityLabel={name}>
          {values.map((value) =>
            isAvailable(value) ? (
              <Chip
                key={value}
                role="radio"
                label={value}
                accessibilityLabel={spoken(name, value, true)}
                isSelected={value === chosen}
                onPress={() => onChoose(value)}
              />
            ) : (
              <NearestChip key={value} name={name} value={value} onPress={() => onChoose(value)} />
            ),
          )}
        </View>
      )}
      {values.every(isAvailable) ? null : (
        <Text style={[textStyles.note, { color: c.muted }]}>
          Dashed: not with this choice, opens the nearest.
        </Text>
      )}
    </View>
  );
}

/** A `Chip` for a value that does not come with the other choices. Never the chosen one. */
function NearestChip({ name, value, onPress }: Pick<SizeProps, 'name' | 'value' | 'onPress'>) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={spoken(name, value, false)}
      accessibilityState={{ checked: false }}
      style={({ pressed }) => [
        styles.nearest,
        { backgroundColor: c.page, borderColor: c.controlLine },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[textStyles.labelSmall, { color: c.muted }]}>{value}</Text>
    </Pressable>
  );
}

/** A tile per size, all of one width however many rows they take. */
function Sizes({ name, values, chosen, isAvailable, onChoose }: ChoiceProps) {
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
        <Size
          key={value}
          name={name}
          value={value}
          width={width}
          isSelected={value === chosen}
          isAvailable={isAvailable(value)}
          onPress={() => onChoose(value)}
        />
      ))}
    </View>
  );
}

interface SizeProps {
  name: string;
  value: string;
  width: number;
  isSelected: boolean;
  isAvailable: boolean;
  onPress: () => void;
}

function Size({ name, value, width, isSelected, isAvailable, onPress }: SizeProps) {
  const c = useColors();
  const dot = Math.min(DOT_MAX, Math.round((millimetres(value) ?? 0) * DOT_PER_MM));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken(name, value, isAvailable)}
      accessibilityState={{ selected: isSelected }}
      style={({ pressed }) => [
        styles.size,
        {
          width,
          backgroundColor: isSelected ? c.tint : c.page,
          borderColor: isSelected ? c.accent : c.controlLine,
        },
        !isAvailable && styles.dashed,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.dotRoom}>
        <View
          style={[
            styles.dot,
            { width: dot, height: dot, backgroundColor: isAvailable ? c.ink : c.muted },
          ]}
        />
      </View>
      <Text style={[textStyles.rowTitle, { color: isAvailable ? c.ink : c.muted }]}>
        {unbroken(value)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  all: { gap: 18 },
  choice: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // As `Chip`, with a dashed line.
  nearest: {
    minHeight: minTouch,
    minWidth: minTouch,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashed: { borderStyle: 'dashed' },
  sizes: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZE_GAP },
  size: {
    minHeight: 92,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingBottom: 14,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  dotRoom: { flexGrow: 1, justifyContent: 'flex-end' },
  dot: { borderRadius: radius.pill },
  pressed: { transform: [{ scale: 0.97 }] },
});
