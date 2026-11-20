import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { fonts, minTouch, radius, textStyles } from '@/lib/theme';

const MIN_LABEL_SCALE = 0.7;

export interface SegmentedProps<T extends string> {
  options: readonly { id: T; label: string }[];
  selected: T;
  onSelect: (id: T) => void;
  /** What the group chooses, read before the options: "Deal type". */
  accessibilityLabel: string;
}

/**
 * A segmented control: one of a few, all visible (Discover's deal switch, the
 * section switch). Drawn in React Native until Expo UI brings the system
 * control (IOS.md 3.0). 44 pt segments, the chosen one raised and announced.
 */
export function Segmented<T extends string>({ options, selected, onSelect, accessibilityLabel }: SegmentedProps<T>) {
  const c = useColors();

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, { backgroundColor: c.surfaceDim }]}
    >
      {options.map((option) => {
        const isSelected = option.id === selected;
        return (
          <Pressable
            key={option.id}
            onPress={() => onSelect(option.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            style={[
              styles.segment,
              isSelected && { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
            ]}
          >
            {/* One line, shrinking to fit, as the system control does: a one-word label can't wrap. */}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={MIN_LABEL_SCALE}
              style={[
                textStyles.subheadline,
                isSelected && styles.selectedLabel,
                styles.label,
                { color: isSelected ? c.ink : c.muted },
              ]}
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
  track: { flexDirection: 'row', padding: 2, gap: 2, borderRadius: radius.control, borderCurve: 'continuous' },
  segment: {
    flex: 1,
    minHeight: minTouch,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control - 2,
    borderCurve: 'continuous',
  },
  label: { textAlign: 'center' },
  selectedLabel: { fontFamily: fonts.semibold },
});
