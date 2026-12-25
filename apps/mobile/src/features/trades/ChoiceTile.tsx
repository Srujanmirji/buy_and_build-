import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface ChoiceTileProps {
  label: string;
  isOn: boolean;
  onPress: () => void;
  isDisabled?: boolean;
}

/** One kind of work to choose, two to a row: white with an outline, navy when chosen. A radio button. */
export function ChoiceTile({ label, isOn, onPress, isDisabled = false }: ChoiceTileProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: isOn, disabled: isDisabled }}
      style={({ pressed }) => [
        styles.choice,
        { backgroundColor: isOn ? c.ink : c.page, borderColor: isOn ? c.ink : c.controlLine },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[textStyles.labelSmall, styles.centre, { color: isOn ? c.onInk : c.ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The row-wrapping box the tiles sit in. */
export function ChoiceGrid({ children }: { children: ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    flexGrow: 1,
    flexBasis: '47%',
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  centre: { textAlign: 'center' },
  pressed: { transform: [{ scale: 0.97 }] },
});
