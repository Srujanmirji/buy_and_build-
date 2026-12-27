import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface IconRowProps {
  icon?: IconName;
  /** In the circle in place of an icon: a builder's first letter. */
  letter?: string;
  title: string;
  note?: ReactNode;
  /** A word at the end in place of the arrow: "Add". */
  action?: string;
  accessibilityLabel?: string;
  onPress: () => void;
}

/** A row in a white card: an icon in a grey circle, or a letter in a tinted one, then the words and an arrow. */
export function IconRow({
  icon,
  letter,
  title,
  note,
  action,
  accessibilityLabel,
  onPress,
}: IconRowProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? (typeof note === 'string' ? `${title}, ${note}` : title)
      }
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.circle, { backgroundColor: letter ? c.tint : c.surface }]}>
        {letter ? (
          <Text style={[textStyles.price, { color: c.ink }]} maxFontSizeMultiplier={1.4}>
            {letter}
          </Text>
        ) : null}
        {icon ? <Icon name={icon} size={21} color={c.ink} /> : null}
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        {note ? <Text style={[textStyles.note, { color: c.muted }]}>{note}</Text> : null}
      </View>
      {action ? (
        <Text style={[textStyles.labelSmall, styles.action, { color: c.ink }]}>{action}</Text>
      ) : (
        <Icon name="chevronRight" size={18} color={c.muted} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 62, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
  action: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.75 },
});
