import { StyleSheet, Text, View } from 'react-native';
import type { OwnProvider, ProviderInterestSummary } from '@buybuild/contracts/types';
import { CountTiles } from '@/features/ui/CountTiles';
import { CutOut } from '@/features/ui/CutOut';
import { Photo } from '@/features/ui/Photo';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { dayWords } from '@/lib/dayWords';
import { displayMaxScale, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { areaName, areaShare, askedThisWeek, people, workAsked } from './ownerInterest';
import { tradeCrop, tradeCut, tradeIcon, tradePicture } from './tradePhotos';

interface PartProps {
  summary: ProviderInterestSummary;
  business: OwnProvider;
}

/** The counts, the work most asked for, where from, and this week's. Never who. */
export function InterestSummary({ summary, business }: PartProps) {
  return (
    <View style={styles.all}>
      <View style={styles.top}>
        <Counts summary={summary} business={business} />
        <MostWanted summary={summary} business={business} />
      </View>
      <Areas areas={summary.areas} />
      <ThisWeek summary={summary} business={business} />
    </View>
  );
}

function Counts({ summary, business }: PartProps) {
  const c = useColors();
  const cut = tradeCut(business.category);
  const words = `${summary.thisMonth === 1 ? 'person' : 'people'} interested this month`;
  return (
    <View style={[styles.counts, { backgroundColor: c.services }]}>
      <View style={styles.head}>
        {cut ? (
          <View style={styles.cut}>
            <CutOut name={cut} height={164 * scale} />
          </View>
        ) : null}
        <View accessible accessibilityLabel={`${summary.thisMonth} ${words}`} style={styles.total}>
          <Text
            style={[textStyles.display, { color: c.ink }]}
            maxFontSizeMultiplier={displayMaxScale}
          >
            {summary.thisMonth}
          </Text>
          <Text style={[textStyles.heading, { color: c.ink }]}>{words}</Text>
        </View>
      </View>
      <View style={[styles.tiles, { backgroundColor: c.page }]}>
        <CountTiles
          tone="services"
          size="large"
          tiles={[
            { value: summary.today, label: 'last 24 hours' },
            { value: summary.thisWeek, label: 'this week' },
            { value: summary.lastMonth, label: 'last month' },
          ]}
        />
      </View>
    </View>
  );
}

function MostWanted({ summary, business }: PartProps) {
  const c = useColors();
  if (!summary.topService) return null;
  const { label, trade } = workAsked(summary.topService.name, business);
  const picture = tradePicture(trade);
  return (
    <View style={[styles.wanted, { backgroundColor: c.page, borderColor: c.line }]}>
      <View style={styles.picture}>
        <Photo
          source={picture}
          crop={tradeCrop(picture)}
          fallbackIcon={tradeIcon(trade)}
          iconSize={36}
          emptyColor={c.servicesPale}
        />
      </View>
      <View style={styles.grow}>
        <Text style={[textStyles.note, { color: c.muted }]}>Most wanted</Text>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          {label}
        </Text>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>
          {summary.topService.count} of {people(summary.thisMonth)}
        </Text>
      </View>
    </View>
  );
}

function Areas({ areas }: { areas: ProviderInterestSummary['areas'] }) {
  const c = useColors();
  if (areas.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Where they are" />
      {areas.map((area) => (
        <View
          key={area.name}
          accessible
          accessibilityLabel={`${areaName(area.name)}, ${people(area.count)}`}
        >
          <View style={styles.areaWords}>
            <Text style={[textStyles.body, styles.grow, { color: c.ink }]}>
              {areaName(area.name)}
            </Text>
            <Text style={[textStyles.price, { color: c.ink }]}>{area.count}</Text>
          </View>
          <View style={[styles.track, { backgroundColor: c.servicesPale }]}>
            <View
              style={[
                styles.track,
                styles.bar,
                { width: `${areaShare(area.count, areas)}%`, backgroundColor: c.ink },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

function ThisWeek({ summary, business }: PartProps) {
  const c = useColors();
  const now = new Date();
  const asked = askedThisWeek(summary.recent, now);
  if (asked.length === 0) return null;
  return (
    <View style={styles.section}>
      <View>
        <SectionTitle title="This week" />
        <Text style={[textStyles.bodySmall, { color: c.muted }]}>
          You see the work and the place, never who asked.
        </Text>
      </View>
      <View style={[styles.list, { backgroundColor: c.page, borderColor: c.line }]}>
        {asked.map((item, index) => {
          const { label } = workAsked(item.service, business);
          const area = item.area ? areaName(item.area) : '';
          const when = dayWords(item.createdAt, now);
          return (
            <View
              key={`${item.createdAt}-${index}`}
              accessible
              accessibilityLabel={[label, area, when].filter(Boolean).join(', ')}
              style={[styles.row, index > 0 && [styles.divided, { borderColor: c.line }]]}
            >
              <View style={styles.grow}>
                <Text style={[textStyles.label, { color: c.ink }]}>{label}</Text>
                {area ? <Text style={[textStyles.note, { color: c.muted }]}>{area}</Text> : null}
              </View>
              <Text style={[textStyles.note, { color: c.muted }]}>{when}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 32 },
  top: { gap: 14 },
  counts: { padding: 8, borderRadius: radius.sheet, borderCurve: 'continuous' },
  head: { minHeight: 164 * scale, justifyContent: 'center', overflow: 'hidden' },
  // Stands on the white tiles; the head cuts off the rest.
  cut: { position: 'absolute', right: 0, top: 8 },
  total: { width: '52%', paddingHorizontal: 12, paddingVertical: 10, gap: 4 },
  tiles: { padding: 12, borderRadius: radius.tile, borderCurve: 'continuous' },
  wanted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  picture: {
    width: 132 * scale,
    height: 116 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  grow: { flex: 1 },
  section: { gap: 14 },
  areaWords: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  track: { height: 14, marginTop: 6, borderRadius: radius.badge },
  bar: { marginTop: 0 },
  list: {
    paddingHorizontal: 16,
    paddingVertical: 2,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divided: { borderTopWidth: 1 },
});
