import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface IconTileProps {
  icon: IconName;
  label: string;
  note?: string;
  onPress: () => void;
}

/** A white box with an icon in a tinted circle: a way into something that has no photo. It fills its column. */
export function IconTile({ icon, label, note, onPress }: IconTileProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={note ? `${label}, ${note}` : label}
      style={({ pressed }) => [styles.tile, { backgroundColor: c.page }, pressed && styles.pressed]}
    >
      <View style={[styles.circle, { backgroundColor: c.tint }]}>
        <Icon name={icon} size={22} color={c.ink} />
      </View>
      <View>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{label}</Text>
        {note ? <Text style={[textStyles.note, { color: c.muted }]}>{note}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexGrow: 1,
    minHeight: 104,
    justifyContent: 'space-between',
    gap: 10,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  circle: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
