import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface IconRowProps {
  icon: IconName;
  title: string;
  /** Small print under the title. */
  detail?: string;
  /** Grey for a plain row, `tint` for something that matters, `danger` for something in the way. */
  look?: 'plain' | 'tint' | 'danger';
  /** A count in a pale pill at the end. */
  count?: string;
  /** Left out, the row only tells. */
  onPress?: () => void;
  /** `link` when it opens a web page. */
  role?: 'button' | 'link';
  accessibilityHint?: string;
  /** At the end, in place of the arrow. */
  children?: ReactNode;
}

/** An icon in a circle, a title and a line of small print. Rows sit in a `RowCard`, with no line between them. */
export function IconRow({
  icon,
  title,
  detail,
  look = 'plain',
  count,
  onPress,
  role = 'button',
  accessibilityHint,
  children,
}: IconRowProps) {
  const c = useColors();
  const fill = { plain: c.surface, tint: c.tint, danger: c.dangerPale }[look];
  const body = (
    <>
      <View style={[styles.circle, { backgroundColor: fill }]}>
        <Icon name={icon} color={c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        {detail ? <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text> : null}
      </View>
      {count ? (
        <View style={[styles.count, { backgroundColor: c.tint }]}>
          <Text style={[textStyles.noteStrong, { color: c.ink }]}>{count}</Text>
        </View>
      ) : null}
      {/* Its own box: a small button hugs the top of a row. */}
      {children ? <View>{children}</View> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={[title, detail, count].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {body}
      {children ? null : <Icon name="chevronRight" size={18} color={c.muted} />}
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
  words: { flex: 1, minWidth: 0, gap: 1 },
  count: {
    minWidth: 28,
    minHeight: 24,
    paddingHorizontal: 9,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
});
