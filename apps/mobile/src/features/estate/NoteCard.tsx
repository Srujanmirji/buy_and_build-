import type { ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface NoteCardProps {
  icon?: IconName;
  title: string;
  message?: string;
  /** White, for a note that only explains; tinted, for one that offers something. */
  isPlain?: boolean;
  /** Beside the words, or under them at large text. */
  action?: ReactNode;
}

/** The room the words want beside a button, at the usual text size. */
const WORDS_WIDTH = 180;

/** A short note among the cards: "Cannot find it?", "Before you pay a booking amount". */
export function NoteCard({ icon, title, message, isPlain = false, action }: NoteCardProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const isStacked = fontScale > stackFromScale && Boolean(action);
  return (
    <View style={[styles.card, { backgroundColor: isPlain ? c.page : c.tint }]}>
      {icon ? <Icon name={icon} size={22} color={c.ink} /> : null}
      <View style={isStacked ? styles.stacked : styles.body}>
        <View
          style={
            isStacked
              ? styles.wordsStacked
              : [styles.words, { flexBasis: WORDS_WIDTH * Math.max(1, fontScale) }]
          }
        >
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
          {message ? <Text style={[textStyles.body, { color: c.ink }]}>{message}</Text> : null}
        </View>
        {action}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  body: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  words: { flexGrow: 1, flexShrink: 1, gap: 2 },
  stacked: { flex: 1, flexDirection: 'column', gap: 12 },
  wordsStacked: { gap: 2 },
});
