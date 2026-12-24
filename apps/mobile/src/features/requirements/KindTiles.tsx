import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { CroppedPicture } from '@/features/ui/CroppedPicture';
import { Icon } from '@/features/ui/Icon';
import { PICTURES } from '@/features/ui/pictures';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { MIDDLE, kindArt } from './kindArt';
import type { RequirementPropertyType } from './requirementForm';

const GAP = 8;

interface Props {
  options: readonly { value: RequirementPropertyType; label: string }[];
  values: readonly RequirementPropertyType[];
  onToggle: (value: RequirementPropertyType) => void;
}

/** The kinds of property as picture tiles, three across, two where "Independent" would break; choose any number. */
export function KindTiles({ options, values, onToggle }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const columns = width < 340 || fontScale > 1.15 ? 2 : 3;
  const column = Math.floor((width - pageEdge * 2 - GAP * (columns - 1)) / columns);
  return (
    <View style={styles.grid} accessibilityLabel="Kind of property">
      {options.map((option) => (
        <KindTile
          key={option.value}
          kind={option.value}
          label={option.label}
          width={column}
          isOn={values.includes(option.value)}
          onPress={() => onToggle(option.value)}
        />
      ))}
    </View>
  );
}

function KindTile({
  kind,
  label,
  width,
  isOn,
  onPress,
}: {
  kind: string;
  label: string;
  width: number;
  isOn: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const { picture, icon, crop } = kindArt(kind);
  const source = picture && PICTURES[picture];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: isOn }}
      style={({ pressed }) => [
        styles.tile,
        {
          width,
          backgroundColor: isOn ? c.propertiesPale : c.page,
          borderColor: isOn ? c.ink : c.controlLine,
        },
        isOn && styles.on,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.picture, { backgroundColor: c.propertiesPale }]}>
        {source === null ? (
          <Icon name={icon} size={32} color={c.ink} />
        ) : (
          <CroppedPicture source={source} crop={crop ?? MIDDLE} />
        )}
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.noteStrong, styles.label, { color: c.ink }]}>{label}</Text>
      </View>
      {isOn ? (
        <View style={[styles.tick, { backgroundColor: c.ink, borderColor: c.page }]}>
          <Icon name="check" size={18} color={c.onInk} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: {
    overflow: 'hidden',
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    borderWidth: 1.5,
  },
  on: { borderWidth: 2 },
  picture: { height: 76, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  words: {
    flexGrow: 1,
    minHeight: 52,
    paddingHorizontal: 6,
    paddingVertical: 4,
    justifyContent: 'center',
  },
  label: { textAlign: 'center' },
  tick: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 32,
    height: 32,
    borderWidth: 2,
    borderRadius: radius.badge,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
