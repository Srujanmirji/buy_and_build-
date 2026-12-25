import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { dayWords } from '@/lib/dayWords';
import { fonts, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { shownService } from './tradeLayout';
import { tradeCrop, tradeIcon, tradePortrait, tradeWeekPhoto } from './tradePhotos';
import type { useMyInterests } from './useInterests';

export type MyInterest = NonNullable<ReturnType<typeof useMyInterests>['data']>[number];

const open = (interest: MyInterest) => router.push(`/services/${interest.listingCode}`);
const spoken = (interest: MyInterest, when: string) =>
  [interest.businessName, shownService(interest.service, interest.category), when].join(', ');

/** This week's: two to a row, a picture of the trade over the name and when. */
export function WeekCard({ interest, now }: { interest: MyInterest; now: Date }) {
  const c = useColors();
  const when = dayWords(interest.createdAt, now);
  return (
    <View style={[styles.card, styles.week, { backgroundColor: c.page, borderColor: c.line }]}>
      <Pressable
        onPress={() => open(interest)}
        accessibilityRole="button"
        accessibilityLabel={spoken(interest, when)}
        style={({ pressed }) => [styles.fill, pressed && styles.pressed]}
      >
        <View style={styles.weekPhoto}>
          <Photo
            source={tradeWeekPhoto(interest.category)}
            crop={tradeCrop(tradeWeekPhoto(interest.category))}
            fallbackIcon={tradeIcon(interest.category)}
            iconSize={44}
            emptyColor={c.servicesPale}
          />
        </View>
        <View style={styles.weekWords}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{interest.businessName}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>
            {shownService(interest.service, interest.category)}
          </Text>
          <View style={styles.whenSlot}>
            <View style={[styles.when, { backgroundColor: c.services }]}>
              <Text style={[textStyles.captionStrong, { color: c.ink }]}>{when}</Text>
            </View>
          </View>
        </View>
      </Pressable>
      {/* Tighter than `Button`, so the drawn words stay on one line across half the screen. */}
      <Pressable
        onPress={() => open(interest)}
        accessibilityRole="button"
        accessibilityLabel={`See ${interest.businessName}`}
        style={({ pressed }) => [
          styles.weekButton,
          { backgroundColor: c.raised },
          pressed && styles.pressed,
        ]}
      >
        <Text style={[textStyles.labelSmall, styles.weekButtonWords, { color: c.ink }]}>
          See the business
        </Text>
      </Pressable>
    </View>
  );
}

/** Older ones: a row with the picture down its left side. */
export function EarlierRow({ interest, now }: { interest: MyInterest; now: Date }) {
  const c = useColors();
  const when = dayWords(interest.createdAt, now);
  return (
    <View style={[styles.card, styles.row, { backgroundColor: c.page, borderColor: c.line }]}>
      <Pressable
        onPress={() => open(interest)}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[styles.rowPhoto, { backgroundColor: c.servicesPale }]}
      >
        <Photo
          source={tradePortrait(interest.category)}
          crop={tradeCrop(tradePortrait(interest.category))}
          fallbackIcon={tradeIcon(interest.category)}
          iconSize={36}
          emptyColor={c.servicesPale}
        />
      </Pressable>
      <View style={styles.fill}>
        <View accessible accessibilityLabel={spoken(interest, when)}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{interest.businessName}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>
            {shownService(interest.service, interest.category)}
          </Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{when}</Text>
        </View>
        <View style={styles.rowButton}>
          <Button
            label="See the business"
            accessibilityLabel={`See ${interest.businessName}`}
            variant="quiet"
            onPress={() => open(interest)}
          />
        </View>
      </View>
    </View>
  );
}

const OFFERS = [
  { icon: 'heart', words: 'Tell a business you are interested' },
  { icon: 'document', words: 'See every business you picked' },
] as const;

/** Signed out: what an account is for here. */
export function AccountOffers() {
  const c = useColors();
  return (
    <View>
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        With an account you can
      </Text>
      <View style={styles.offers}>
        {OFFERS.map(({ icon, words }, index) => (
          <View
            key={icon}
            style={[styles.offer, index > 0 && [styles.divided, { borderTopColor: c.line }]]}
          >
            <View style={[styles.tile, { backgroundColor: c.services }]}>
              <Icon name={icon} size={22} color={c.ink} />
            </View>
            <Text style={[textStyles.rowTitle, styles.fill, { color: c.ink }]}>{words}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  week: { flex: 1 },
  fill: { flex: 1 },
  weekPhoto: { height: 176 * scale },
  weekWords: { flexGrow: 1, padding: 12, gap: 2 },
  // To the foot of the card, never closer than this to the trade.
  whenSlot: { marginTop: 'auto', paddingTop: 8 },
  when: {
    alignSelf: 'flex-start',
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: radius.badge,
    borderCurve: 'continuous',
  },
  weekButton: {
    minHeight: 52,
    marginHorizontal: 12,
    marginBottom: 12,
    paddingHorizontal: 4,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  weekButtonWords: { fontFamily: fonts.heading, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 14, padding: 12 },
  rowPhoto: {
    width: 112 * scale,
    minHeight: 112 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  rowButton: { marginTop: 10 },
  offers: { marginTop: 14 },
  offer: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  divided: { borderTopWidth: 1 },
  tile: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
