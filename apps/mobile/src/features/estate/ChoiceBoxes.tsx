import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface ChoiceBoxesProps<T extends string> {
  options: readonly {
    id: T;
    label: string;
    /** Its share of the row; 1 when not said. */ weight?: number;
  }[];
  isOn: (id: T) => boolean;
  onPress: (id: T) => void;
  height: number;
  textStyle: TextStyle;
  role: 'radio' | 'checkbox';
  /** Read before each label: "Bedrooms". */
  question: string;
}

/** One row of equal choice boxes, on the section's tint when on: bedrooms, who a PG is for. */
export function ChoiceBoxes<T extends string>({
  options,
  isOn,
  onPress,
  height,
  textStyle,
  role,
  question,
}: ChoiceBoxesProps<T>) {
  const c = useColors();
  return (
    <View
      style={styles.row}
      accessibilityRole={role === 'radio' ? 'radiogroup' : undefined}
      accessibilityLabel={question}
    >
      {options.map((option) => {
        const isChosen = isOn(option.id);
        return (
          <Pressable
            key={option.id || option.label}
            onPress={() => onPress(option.id)}
            accessibilityRole={role}
            accessibilityLabel={`${question}: ${option.label}`}
            accessibilityState={{ checked: isChosen }}
            style={({ pressed }) => [
              styles.box,
              {
                flex: option.weight ?? 1,
                minHeight: height,
                backgroundColor: isChosen ? c.tint : c.page,
                borderColor: isChosen ? c.accent : c.controlLine,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[textStyle, styles.label, { color: c.ink }]}
              numberOfLines={1}
              adjustsFontSizeToFit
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
  row: { flexDirection: 'row', gap: 8 },
  box: {
    paddingHorizontal: 2,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { textAlign: 'center' },
  pressed: { transform: [{ scale: 0.97 }] },
});
