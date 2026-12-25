import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { CatalogueFacet } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { bagName, productCount } from './materialFilters';

const BAG = 'M4 4 Q50 9 96 4 Q88 24 90 62 Q90 102 97 127 L3 127 Q10 102 10 62 Q12 24 4 4 Z';
const STITCHES = 'M9 15 Q50 20 91 15';

interface TypeBagsProps {
  types: readonly CatalogueFacet[];
  chosen: readonly string[];
  onToggle: (type: CatalogueFacet) => void;
}

/**
 * Cement's types as plain bags standing on a line, the ticked one taller and
 * navy. No maker's mark, as everywhere. A bag grows with large text.
 */
export function TypeBags({ types, chosen, onToggle }: TypeBagsProps) {
  const c = useColors();
  return (
    <View style={styles.shelf} role="group" accessibilityLabel="Type of cement">
      {types.map((type) => {
        const isOn = chosen.includes(type.slug);
        // One of its own types is ticked below, not the whole of it.
        const isPartly =
          !isOn && (type.subcategories ?? []).some((each) => chosen.includes(each.slug));
        const ink = isOn ? c.onInk : c.ink;
        const fill = isOn ? c.ink : type.count > 0 ? c.materialsPale : c.page;
        // Every bag not ticked needs an edge that can be seen: its fill is too faint on white.
        const edge = isPartly || isOn ? c.ink : c.controlLine;
        const words = type.count > 0 ? productCount(type.count) : 'None';
        return (
          <Pressable
            key={type.slug}
            onPress={() => onToggle(type)}
            accessibilityRole="checkbox"
            accessibilityLabel={`${type.name}, ${words}`}
            accessibilityState={{ checked: isPartly ? 'mixed' : isOn }}
            style={({ pressed }) => [styles.column, pressed && styles.pressed]}
          >
            <View style={[styles.bag, isOn && styles.tall]}>
              <Svg style={StyleSheet.absoluteFill} viewBox="3 3 94 125" preserveAspectRatio="none">
                <Path d={BAG} fill={fill} stroke={edge} strokeWidth={isPartly ? 2 : 1} />
                <Path d={STITCHES} fill="none" stroke={ink} strokeWidth={1} strokeDasharray="3 3" />
              </Svg>
              <Text style={[textStyles.heading, styles.words, { color: ink }]}>
                {bagName(type.name)}
              </Text>
              <Text style={[textStyles.caption, styles.words, { color: ink }]}>{words}</Text>
              {isOn ? (
                <View style={styles.tick}>
                  <Icon name="check" size={24} color={ink} />
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      })}
      <View style={[styles.ground, { backgroundColor: c.ink }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Three to a row, as drawn; a fourth starts another.
  shelf: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    columnGap: 8,
    rowGap: 8,
  },
  column: { flexBasis: '30%', flexGrow: 1, maxWidth: '32.5%' },
  bag: { minHeight: 128, paddingTop: 34, paddingBottom: 12, paddingHorizontal: 14 },
  tall: { minHeight: 152 },
  words: { textAlign: 'center' },
  tick: { marginTop: 12, alignItems: 'center' },
  ground: { width: '100%', height: 3, marginTop: -8, borderRadius: 2 },
  pressed: { opacity: 0.75 },
});
