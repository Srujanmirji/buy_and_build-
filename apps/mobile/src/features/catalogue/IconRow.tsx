import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface IconRowProps {
  icon: IconName;
  title: string;
  detail?: string;
  /** Without it the row only says something. */
  onPress?: () => void;
  /** On the section's tint: the one that matters most here. */
  isTinted?: boolean;
  /** At the end, in place of the arrow. */
  right?: ReactNode;
  /** A line over it, for a row under another. */
  isRuled?: boolean;
}

/** A row of a white card: an icon in a circle, what it is and a grey line under it. */
export function IconRow({ icon, title, detail, onPress, isTinted = false, right, isRuled = false }: IconRowProps) {
  const c = useColors();
  const rule = isRuled && { borderTopWidth: 1, borderTopColor: c.line };
  const words = (
    <>
      <View style={[styles.circle, { backgroundColor: isTinted ? c.tint : c.surface }]}>
        <Icon name={icon} size={20} color={c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        {detail ? <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text> : null}
      </View>
    </>
  );
  const end = right ?? (onPress ? <Icon name="chevronRight" size={18} color={c.muted} /> : null);
  // A button at the end is its own target, so the row around it is not one.
  if (!onPress || right) {
    return (
      <View style={[styles.row, rule]}>
        <View style={styles.group} accessible>
          {words}
        </View>
        {end}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, rule, pressed && styles.pressed]}
    >
      {words}
      {end}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  group: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 1 },
  pressed: { opacity: 0.75 },
});
