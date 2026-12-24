import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

const MIN_LABEL_SCALE = 0.7;
/** Past this, "Properties" is cut off in a third of a 360 wide phone, even shrunk. */
const MAX_LABEL_SCALE = 1.6;

export interface SegmentedProps<T extends string> {
  options: readonly { id: T; label: string }[];
  selected: T;
  onSelect: (id: T) => void;
  /** What the group chooses, read before the options: "Deal type". */
  accessibilityLabel: string;
  /** Over a photo: a dark see-through track. iPhone's system control ignores it. */
  isOnPhoto?: boolean;
}

/**
 * A segmented control: one of a few, all visible (Discover's deal switch, the
 * section switch). Drawn in React Native until Expo UI brings the system
 * control (IOS.md 3.0). The chosen one is raised, heavier and announced.
 */
export function Segmented<T extends string>({ options, selected, onSelect, accessibilityLabel, isOnPhoto = false }: SegmentedProps<T>) {
  const c = useColors();

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, { backgroundColor: isOnPhoto ? c.overPhoto : c.surface }]}
    >
      {options.map((option) => {
        const isSelected = option.id === selected;
        return (
          <Pressable
            key={option.id}
            onPress={() => onSelect(option.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            style={({ pressed }) => [
              styles.segment,
              isSelected && { backgroundColor: c.raised },
              pressed && styles.pressed,
            ]}
          >
            {/* One line, shrinking to fit, as the system control does: a one-word label can't wrap. */}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={MIN_LABEL_SCALE}
              maxFontSizeMultiplier={MAX_LABEL_SCALE}
              style={[isSelected ? textStyles.labelStrong : textStyles.label, styles.label, { color: c.ink }]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: 4, borderRadius: radius.pill },
  segment: {
    flex: 1,
    minHeight: minTouch,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  label: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
