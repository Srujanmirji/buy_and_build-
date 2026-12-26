import { StyleSheet, Text, View, type ColorValue } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The first letter of a name in a circle, or a person when there is no name yet. Decoration: the name is beside it. */
export function Initial({ name, fill }: { name: string | null | undefined; fill: ColorValue }) {
  const c = useColors();
  const letter = Array.from(name?.trim() ?? '')[0]?.toUpperCase();
  return (
    <View style={[styles.circle, { backgroundColor: fill }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {letter ? (
        <Text style={[textStyles.title, { color: c.ink }]} maxFontSizeMultiplier={1.3}>
          {letter}
        </Text>
      ) : (
        <Icon name="user" size={28} color={c.ink} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { width: 60, height: 60, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
