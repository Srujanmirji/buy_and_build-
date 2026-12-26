import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface IconRowProps {
  icon: IconName;
  title: string;
  subtitle?: string;
  /** Left out for a row that only says something: then it has no arrow. */
  onPress?: () => void;
  accessibilityLabel?: string;
}

/** An icon in a circle, a title and a line under it. Goes inside `RowsCard`. */
export function IconRow({ icon, title, subtitle, onPress, accessibilityLabel }: IconRowProps) {
  const c = useColors();
  const content = (
    <>
      <View style={[styles.circle, { backgroundColor: c.tint }]}>
        <Icon name={icon} size={21} color={c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        {subtitle ? <Text style={[textStyles.note, { color: c.muted }]}>{subtitle}</Text> : null}
      </View>
      {onPress ? <Icon name="chevronRight" size={18} color={c.muted} /> : null}
    </>
  );
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, subtitle].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={styles.row} accessible>
      {content}
    </View>
  );
}

/** The white card a list of rows sits in. */
export function RowsCard({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.card, { backgroundColor: c.page }]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  circle: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  words: { flex: 1, gap: 1 },
  pressed: { opacity: 0.75 },
});
