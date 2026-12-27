import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { dayWords } from '@/lib/dayWords';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { shownService } from './tradeLayout';
import { tradeCrop, tradeCut, tradeIcon, tradePicture } from './tradePhotos';
import type { useMyInterests } from './useInterests';

export type MyInterest = NonNullable<ReturnType<typeof useMyInterests>['data']>[number];

const open = (interest: MyInterest) => router.push(`/services/${interest.listingCode}`);
const spoken = (interest: MyInterest, when: string) =>
  [interest.businessName, shownService(interest.service, interest.category), when].join(', ');

/** This week's: two to a row, the trade's person or picture over the name and when. */
export function WeekCard({ interest, now }: { interest: MyInterest; now: Date }) {
  const c = useColors();
  const when = dayWords(interest.createdAt, now);
  const cut = tradeCut(interest.category);
  const picture = tradePicture(interest.category);
  return (
    <View style={[styles.week, { backgroundColor: c.page }]}>
      <Pressable
        onPress={() => open(interest)}
        accessibilityRole="button"
        accessibilityLabel={spoken(interest, when)}
        style={({ pressed }) => [styles.fill, pressed && styles.pressed]}
      >
        <View style={[styles.weekPhoto, { backgroundColor: c.tint }]}>
          {cut ? (
            <CutOut name={cut} height={PHOTO * scale} />
          ) : (
            <View style={StyleSheet.absoluteFill}>
              <Photo
                source={picture}
                crop={tradeCrop(picture)}
                fallbackIcon={tradeIcon(interest.category)}
                iconSize={44}
                emptyColor={c.tint}
              />
            </View>
          )}
        </View>
        <View style={styles.weekWords}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{interest.businessName}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>
            {shownService(interest.service, interest.category)}
          </Text>
          <View style={styles.when}>
            <Badge label={when} tone="tint" />
          </View>
        </View>
      </Pressable>
      <Button
        label="See"
        accessibilityLabel={`See ${interest.businessName}`}
        variant="soft"
        size="small"
        isStretched
        onPress={() => open(interest)}
      />
    </View>
  );
}

/** Older ones: rows that together make one white card. */
export function EarlierRow({
  interest,
  now,
  isFirst,
  isLast,
}: {
  interest: MyInterest;
  now: Date;
  isFirst: boolean;
  isLast: boolean;
}) {
  const c = useColors();
  const when = dayWords(interest.createdAt, now);
  const picture = tradePicture(interest.category);
  return (
    <View
      style={[
        styles.rows,
        { backgroundColor: c.page },
        isFirst && styles.firstRow,
        isLast && styles.lastRow,
      ]}
    >
      <Pressable
        onPress={() => open(interest)}
        accessibilityRole="button"
        accessibilityLabel={spoken(interest, when)}
        style={({ pressed }) => [
          styles.row,
          !isFirst && [styles.divided, { borderTopColor: c.line }],
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.rowPhoto}>
          <Photo
            source={picture}
            crop={tradeCrop(picture)}
            fallbackIcon={tradeIcon(interest.category)}
            iconSize={26}
            emptyColor={c.tint}
          />
        </View>
        <View style={styles.fill}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{interest.businessName}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>
            {shownService(interest.service, interest.category)}, {when}
          </Text>
        </View>
        <Icon name="chevronRight" size={18} color={c.muted} />
      </Pressable>
    </View>
  );
}

const PHOTO = 128;
const styles = StyleSheet.create({
  week: { flex: 1, padding: 8, gap: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  fill: { flex: 1 },
  weekPhoto: {
    height: PHOTO * scale,
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  weekWords: { flexGrow: 1, paddingTop: 10, paddingHorizontal: 4, gap: 2 },
  // To the foot of the card, never closer than this to the trade.
  when: { marginTop: 'auto', paddingTop: 8 },
  rows: { paddingHorizontal: 14 },
  firstRow: {
    paddingTop: 4,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderCurve: 'continuous',
  },
  lastRow: {
    paddingBottom: 4,
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowPhoto: {
    width: 60,
    height: 60,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  divided: { borderTopWidth: 1 },
  pressed: { opacity: 0.75 },
});
