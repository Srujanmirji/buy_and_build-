import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { toneColors } from '@/features/ui/tone';
import { PICTURES } from '@/features/ui/pictures';
import { radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { IconRow } from './IconRow';

/** The pieces the Sell tab's faces share. */

export interface LinkRow {
  title: string;
  /** The grey line under it: "See everyone who asked". */
  value: string;
  icon?: IconName;
  /** A word at the end in place of the arrow: "Add". */
  action?: string;
  onPress: () => void;
}

/** A white card of rows that open the seller's other pages. */
export function LinkRows({ rows }: { rows: readonly LinkRow[] }) {
  const c = useColors();
  return (
    <View style={[styles.rows, { backgroundColor: c.page }]}>
      {rows.map(({ title, value, icon = 'document', action, onPress }) => (
        <IconRow
          key={title}
          icon={icon}
          title={title}
          note={value}
          action={action}
          onPress={onPress}
        />
      ))}
    </View>
  );
}

/** A line in a white card that only tells: an icon in a grey circle, or a step's number in a tinted one. */
export function FactRow({
  icon,
  number,
  title,
  note,
}: {
  icon?: IconName;
  number?: number;
  title: string;
  note?: string;
}) {
  const c = useColors();
  return (
    <View style={styles.fact} accessible>
      <View
        style={[
          number ? styles.number : styles.circle,
          { backgroundColor: number ? c.tint : c.surface },
        ]}
      >
        {number ? <Text style={[textStyles.rowTitle, { color: c.ink }]}>{number}</Text> : null}
        {icon ? <Icon name={icon} size={21} color={c.ink} /> : null}
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        {note ? <Text style={[textStyles.caption, { color: c.muted }]}>{note}</Text> : null}
      </View>
    </View>
  );
}

const STEP_ICONS = { done: 'check', now: 'clock', stuck: 'warning', later: 'clock' } as const;

/** A step on the way to an answer: done, under way, held up, or still to come. The note says which. */
export function StepRow({
  title,
  note,
  state,
  icon = STEP_ICONS[state],
}: {
  title: string;
  note: string | null;
  state: keyof typeof STEP_ICONS;
  icon?: IconName;
}) {
  const c = useColors();
  const fill = state === 'done' ? c.action : state === 'later' ? c.raised : c.waitPale;
  return (
    <View style={styles.fact} accessible>
      <View style={[styles.number, { backgroundColor: fill }]}>
        <Icon name={icon} size={18} color={state === 'done' ? c.onAction : c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        {note ? <Text style={[textStyles.caption, { color: c.muted }]}>{note}</Text> : null}
      </View>
    </View>
  );
}

/** How many asked and how many are live, each on its card. */
export function SellCounts({ asked, live }: { asked: string; live: number }) {
  const c = useColors();
  const tiles = [
    { value: asked, label: asked === '1' ? 'person asked this month' : 'people asked this month' },
    { value: String(live), label: live === 1 ? 'listing live' : 'listings live' },
  ];
  return (
    <View style={styles.counts}>
      {tiles.map((tile) => (
        <View
          key={tile.label}
          accessible
          accessibilityLabel={`${tile.value} ${tile.label}`}
          style={[styles.count, { backgroundColor: c.page }]}
        >
          <Text style={[textStyles.display, { color: c.ink }]}>{tile.value}</Text>
          <Text style={[textStyles.caption, { color: c.muted }]}>{tile.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** The way to a business page, on the services' own tint. */
export function BusinessOffer({ onPress }: { onPress: () => void }) {
  const c = useColors();
  const isStacked = useWindowDimensions().fontScale > stackFromScale;
  return (
    <View style={[styles.offer, { backgroundColor: toneColors('services').tint }]}>
      <View style={styles.offerWords}>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          Do building work too?
        </Text>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>
          List your business so people nearby can find you.
        </Text>
        <View style={styles.offerButton}>
          <Button
            label="List it"
            size="small"
            variant="dark"
            accessibilityLabel="List your business"
            onPress={onPress}
          />
        </View>
      </View>
      {isStacked ? null : (
        <Image
          source={PICTURES.contractorCut ?? undefined}
          style={styles.offerPicture}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
}

const card = { borderRadius: radius.card, borderCurve: 'continuous' } as const;

const styles = StyleSheet.create({
  rows: { ...card, paddingVertical: 6, paddingHorizontal: 14 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
  counts: { flexDirection: 'row', gap: 10 },
  count: { ...card, flex: 1, padding: 14 },
  offer: { ...card, flexDirection: 'row', alignItems: 'flex-end', overflow: 'hidden' },
  offerWords: { flex: 1, gap: 4, padding: 18 },
  offerPicture: { width: 124, height: 150, marginRight: 8 },
  offerButton: { marginTop: 8, alignSelf: 'flex-start' },
});
