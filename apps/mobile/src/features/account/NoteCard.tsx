import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface NoteCardProps {
  icon: IconName;
  title?: string;
  message: string;
  tone?: 'tint' | 'good' | 'danger' | 'plain';
  /** At the end of the row: a link. */
  children?: ReactNode;
}

/** One thing worth knowing, with a small icon: "Keep this code to yourself". `plain` is a white card. */
export function NoteCard({ icon, title, message, tone = 'tint', children }: NoteCardProps) {
  const c = useColors();
  const fill = { tint: c.tint, good: c.goodPale, danger: c.dangerPale, plain: c.page }[tone];
  const ink = tone === 'danger' ? c.danger : c.ink;
  return (
    <View style={[styles.card, { backgroundColor: fill }, children ? styles.withLink : null]}>
      <Icon name={icon} color={ink} />
      <View style={styles.words}>
        {title ? <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text> : null}
        <Text style={[textStyles.body, { color: c.ink }]}>{message}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  withLink: { alignItems: 'center', paddingVertical: 4 },
  words: { flex: 1, minWidth: 0, gap: 2 },
});
