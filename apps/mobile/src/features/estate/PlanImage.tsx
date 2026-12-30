import { useState } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { palettes, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** A plan is black lines, often on nothing at all, so its paper is white in both themes. */
const PAPER = palettes.light.neutral.page;
const FAILED = 'Could not load this plan';

interface PlanImageProps {
  uri: string;
  /** The box the drawing is fitted into. */
  style: StyleProp<ViewStyle>;
  /** Said for the drawing, where nothing around it says what it is. */
  label?: string;
  /** Large enough to say in words that it did not load. */
  isLarge?: boolean;
}

/** A floor plan, whole and never cropped: one with its edges cut off is no use. One that will not load says so on grey. */
export function PlanImage({ uri, style, label, isLarge = false }: PlanImageProps) {
  const c = useColors();
  // The address that failed, not a flag, so a new plan in the same place gets its own try.
  const [failed, setFailed] = useState<string | null>(null);
  const hasFailed = failed === uri;

  return (
    <View
      style={[style, hasFailed ? [styles.failed, { backgroundColor: c.surface }] : { backgroundColor: PAPER }]}
      accessible={label !== undefined}
      accessibilityRole={label === undefined ? undefined : 'image'}
      accessibilityLabel={label !== undefined && hasFailed ? `${label}. ${FAILED}` : label}
    >
      {hasFailed ? (
        <>
          <Icon name="floors" size={isLarge ? 40 : 24} color={c.ink} />
          {isLarge ? <Text style={[textStyles.note, styles.words, { color: c.ink }]}>{FAILED}</Text> : null}
        </>
      ) : (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" onError={() => setFailed(uri)} accessibilityIgnoresInvertColors />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  failed: { alignItems: 'center', justifyContent: 'center' },
  words: { marginTop: 6, paddingHorizontal: 8, textAlign: 'center' },
});
