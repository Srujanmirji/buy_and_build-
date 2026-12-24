import { Pressable, StyleSheet, Text, View } from 'react-native';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { SEARCH_BEDROOM_OPTIONS } from './requirementForm';

/** Bedrooms in one track, as drawn; any number of them may be on, so these are checkboxes and not `Segmented`. */
export function BedroomTrack({
  values,
  onToggle,
}: {
  values: readonly string[];
  onToggle: (value: string) => void;
}) {
  const c = useColors();
  return (
    <View style={[styles.track, { borderColor: c.controlLine }]} accessibilityLabel="Bedrooms">
      {SEARCH_BEDROOM_OPTIONS.map((option) => {
        const isOn = values.includes(option.value);
        return (
          <Pressable
            key={option.value}
            onPress={() => onToggle(option.value)}
            accessibilityRole="checkbox"
            accessibilityLabel={`Bedrooms: ${option.label}`}
            accessibilityState={{ checked: isOn }}
            style={({ pressed }) => [
              styles.segment,
              isOn ? { backgroundColor: c.ink } : pressed && { backgroundColor: c.raised },
            ]}
          >
            <Text style={[textStyles.labelSmall, { color: isOn ? c.onInk : c.ink }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    padding: 4,
    borderWidth: 1,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  segment: {
    flexGrow: 1,
    minHeight: minTouch,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.segment,
    borderCurve: 'continuous',
  },
});
