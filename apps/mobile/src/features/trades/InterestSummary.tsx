import { StyleSheet, Text, View } from 'react-native';
import type { OwnProvider, ProviderInterestSummary } from '@buybuild/contracts/types';
import { Photo } from '@/features/ui/Photo';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { dayWords } from '@/lib/dayWords';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Figures } from './Figures';
import { areaName, areaShare, askedThisWeek, people, workAsked } from './ownerInterest';
import { PersonBanner } from './PersonBanner';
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
  const words = `${summary.thisMonth === 1 ? 'person' : 'people'} interested this month`;
  return (
    <>
      <PersonBanner
        title={`${summary.thisMonth} ${words}`}
        message="You see the work and the place, never who asked."
        cut={tradeCut(business.category)}
      />
      <View style={[styles.areas, { backgroundColor: c.page }]}>
        <Figures
          figures={[
            { value: summary.today, label: 'last 24 hours' },
            { value: summary.thisWeek, label: 'this week' },
            { value: summary.lastMonth, label: 'last month' },
          ]}
        />
      </View>
    </>
  );
}

function MostWanted({ summary, business }: PartProps) {
  const c = useColors();
  if (!summary.topService) return null;
  const { label, trade } = workAsked(summary.topService.name, business);
  const picture = tradePicture(trade);
  return (
    <View style={[styles.wanted, { backgroundColor: c.page }]}>
      <View style={styles.picture}>
        <Photo
          source={picture}
          crop={tradeCrop(picture)}
          fallbackIcon={tradeIcon(trade)}
          iconSize={36}
          emptyColor={c.tint}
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
      <View style={[styles.areas, { backgroundColor: c.page }]}>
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
            <View style={[styles.track, { backgroundColor: c.tint }]}>
              <View
                style={[
                  styles.track,
                  styles.bar,
                  { width: `${areaShare(area.count, areas)}%`, backgroundColor: c.accent },
                ]}
              />
            </View>
          </View>
        ))}
      </View>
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
      <SectionTitle title="This week" />
      <View style={[styles.list, { backgroundColor: c.page }]}>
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
  all: { gap: 20 },
  top: { gap: 12 },
  wanted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  picture: {
    width: 92 * scale,
    height: 84 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  grow: { flex: 1 },
  areas: { padding: 14, gap: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  section: { gap: 12 },
  areaWords: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  track: { height: 8, marginTop: 6, borderRadius: radius.pill },
  bar: { marginTop: 0 },
  list: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divided: { borderTopWidth: 1 },
});
