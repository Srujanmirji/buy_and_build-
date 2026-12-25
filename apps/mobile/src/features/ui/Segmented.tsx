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
  /** Kept for callers that draw it over a photo: the track is white wherever it is. */
  isOnPhoto?: boolean;
}

/**
 * A segmented control: one of a few, all visible (Discover's deal switch, the
 * section switch). Drawn here for both phones, so they look the same. The
 * chosen one is filled navy and announced.
 */
export function Segmented<T extends string>({ options, selected, onSelect, accessibilityLabel }: SegmentedProps<T>) {
  const c = useColors();

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, { backgroundColor: c.page, borderColor: c.controlLine }]}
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
              options.length === 2 && styles.half,
              isSelected ? { backgroundColor: c.ink } : pressed && { backgroundColor: c.raised },
            ]}
          >
            {/* One line, shrinking to fit: a one-word label can't wrap. */}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={MIN_LABEL_SCALE}
              maxFontSizeMultiplier={MAX_LABEL_SCALE}
              style={[textStyles.labelSmall, styles.label, { color: isSelected ? c.onInk : c.ink }]}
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
  // Each as wide as its word, then sharing what is left: equal quarters cut "Commercial" off on a 320 wide phone.
  // Large text takes a second line. Two are drawn as equal halves.
  track: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 4, borderWidth: 1, borderRadius: radius.tile, borderCurve: 'continuous' },
  segment: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: minTouch,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.segment,
    borderCurve: 'continuous',
  },
  half: { flexBasis: 0 },
  label: { textAlign: 'center' },
});
