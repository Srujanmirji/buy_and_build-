import { StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface StrengthTipRow {
  icon: IconName;
  title: string;
  detail?: string;
  /** The way to do it; left out where there is none. */
  link?: {
    label: string;
    onPress: () => void;
    /** What a screen reader hears after the label, where two rows share a title. */
    about?: string;
  };
}

/** How complete the listing is, as a bar, with what would make it stronger under it. */
export function StrengthCard({ percent, tips }: { percent: number; tips: readonly StrengthTipRow[] }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <View style={styles.head}>
        <Text style={[textStyles.rowTitle, styles.words, { color: c.ink }]}>Listing strength</Text>
        <Text style={[textStyles.price, { color: c.ink }]}>{percent}%</Text>
      </View>
      <View
        style={[styles.track, { backgroundColor: c.tint }]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Listing strength"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
      >
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: c.accent }]} />
      </View>
      {tips.map((tip) => (
        <TipRow key={tip.detail ?? tip.title} {...tip} />
      ))}
    </View>
  );
}

/** An icon in a grey circle, a few words, and the way to do it. */
export function TipRow({ icon, title, detail, link }: StrengthTipRow) {
  const c = useColors();
  return (
    <View style={styles.row}>
      <View style={[styles.circle, { backgroundColor: c.surface }]}>
        <Icon name={icon} size={21} color={c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        {detail ? <Text style={[textStyles.caption, { color: c.muted }]}>{detail}</Text> : null}
      </View>
      {link ? <TextLink label={link.label} accessibilityLabel={`${link.label}: ${link.about ?? title}`} isAtEnd onPress={link.onPress} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  track: { height: 10, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 10, borderRadius: radius.pill },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
});
