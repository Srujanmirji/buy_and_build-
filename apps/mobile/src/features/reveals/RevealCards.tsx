import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button } from '@/features/ui/Button';
import { HouseShape } from '@/features/ui/HouseShape';
import { Icon } from '@/features/ui/Icon';
import { TextLink } from '@/features/ui/TextLink';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { standardEase } from '@/lib/motion';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { allowanceResetsOn, formatPhone, formatPhoneShort } from './contactState';
import { limitTitle, meterBars, revealsLeft, seenLine } from './revealWords';
import type { Contact } from './useContact';

/**
 * The drawn cards of a number's four states: signed out, shown, none left and
 * refused. Only `RevealedCard` is ever given a number, and only the answer to a
 * reveal (contact-gating rule).
 */

/** From the peak to the walls, and to the lock, of the sign-in house. */
const ROOF = 64;
const LOCK_TOP = 43;
const FADE_MS = 200;
/** The widest these lines run at the drawn text size, so they break where the boards balance them. */
const LINE = { house: 300, limit: 312, stay: 240 };

/** Signed out: the house that asks them to sign in (board OwnerSignIn). */
export function SignInPanel({
  poster,
  place,
  onPress,
}: {
  /** Who posted it: "owner", "agent", "builder". */
  poster: string;
  /** What they come back to: a plot or a shop is not a "home". */
  place: 'home' | 'page';
  onPress: () => void;
}) {
  const c = useColors();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width - pageEdge * 2, height: 0 });
  return (
    <View style={styles.house} onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}>
      {size.height > 0 ? (
        <View style={styles.shape}>
          <HouseShape width={size.width} height={size.height} roof={ROOF} fill={c.properties} />
        </View>
      ) : null}
      <View style={[styles.lock, { backgroundColor: c.page }]}>
        <Icon name="lock" size={28} color={c.ink} />
      </View>
      <Text style={[textStyles.title, styles.centre, styles.houseTitle, { color: c.ink, maxWidth: LINE.house * scale * window.fontScale }]} accessibilityRole="header">
        Sign in to see the {poster}’s number
      </Text>
      <Text style={[textStyles.body, styles.centre, styles.houseWords, { color: c.ink }]}>
        It is free. You come back to this {place} after.
      </Text>
      <View style={styles.houseAction}>
        <Button label={`Contact ${poster}`} icon="phone" onPress={onPress} />
      </View>
    </View>
  );
}

/** The number, once it has been asked for (board Revealed). It fades in where the lock was. */
export function RevealedCard({
  name,
  line,
  who,
  revealed,
  quota,
  tone = 'properties',
  onCall,
  onFind,
}: {
  /** Left out where a sheet's title already names them. */
  name?: string;
  /** "Owner of this villa". */
  line?: string;
  /** "the owner", "this business". */
  who: string;
  revealed: NonNullable<Contact['revealed']>;
  /** The month's allowance, for the meter; null while it is not known. */
  quota: number | null;
  tone?: SectionTone;
  onCall: (phone: string) => void;
  /** "Find it again in Account". */
  onFind: () => void;
}) {
  const c = useColors();
  const [shown] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(shown, { toValue: 1, duration: FADE_MS, easing: standardEase, useNativeDriver: true }).start();
  }, [shown]);
  const second = revealed.secondaryPhone;

  return (
    <Animated.View style={[styles.card, styles.revealed, { backgroundColor: toneColors(tone).pale, opacity: shown }]}>
      {name ? (
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          {name}
        </Text>
      ) : null}
      {line ? <Text style={[textStyles.bodySmall, { color: c.ink }]}>{line}</Text> : null}
      <Text
        style={[textStyles.display, styles.number, { color: c.ink }]}
        selectable
        numberOfLines={1}
        adjustsFontSizeToFit
        accessibilityLabel={`Phone number ${formatPhone(revealed.phone)}`}
      >
        {formatPhoneShort(revealed.phone)}
      </Text>
      <Text style={[textStyles.bodySmall, styles.seen, { color: c.ink }]}>{seenLine(revealed.wasAlreadyRevealed, who)}</Text>
      {/* A second number comes only with the first. */}
      {second ? (
        <View style={styles.second}>
          <Button label={`Also ${formatPhone(second)}`} variant="secondary" onPress={() => onCall(second)} />
        </View>
      ) : null}
      <RevealMeter remaining={revealed.revealsRemaining} quota={quota} />
      <Text style={[textStyles.label, styles.left, { color: c.ink }]}>{revealsLeft(revealed.revealsRemaining)}</Text>
      <View style={styles.find}>
        <TextLink label="Find it again in Account" onPress={onFind} />
      </View>
    </Animated.View>
  );
}

/** None left this month (board RevealLimit). `children` are what can still be done. */
export function RevealLimitCard({
  quota,
  resetsAt,
  tone = 'properties',
  children,
}: {
  quota: number;
  resetsAt?: string;
  tone?: SectionTone;
  children?: ReactNode;
}) {
  const c = useColors();
  const lineScale = scale * useWindowDimensions().fontScale;
  return (
    <View style={[styles.card, { backgroundColor: toneColors(tone).pale }]}>
      <RevealMeter remaining={0} quota={quota} />
      <Text style={[textStyles.title, styles.cardTitle, { color: c.ink, maxWidth: LINE.limit * lineScale }]} accessibilityRole="header">
        {limitTitle(quota)}
      </Text>
      <Text style={[textStyles.label, styles.date, { color: c.ink }]}>
        They come back on {allowanceResetsOn(resetsAt, new Date())}.
      </Text>
      <Text style={[textStyles.bodySmall, { color: c.ink, maxWidth: LINE.stay * lineScale }]}>Numbers you have already revealed stay in Account.</Text>
      {/* An owner with a paid plan gives this number free. Only the server knows. */}
      <Text style={[textStyles.bodySmall, styles.cover, { color: c.ink, backgroundColor: c.page }]}>
        Some owners cover this for you. If this one does not, we will tell you.
      </Text>
      {children}
    </View>
  );
}

/** The server said no to this number (board RevealRefused): its reason, large. */
export function RefusedCard({ message }: { message: string }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.propertiesPale }]}>
      <View style={[styles.plate, { backgroundColor: c.ink }]}>
        <Icon name="phoneOff" size={30} color={c.onInk} />
      </View>
      <Text style={[textStyles.title, styles.cardTitle, { color: c.ink }]} accessibilityRole="alert">
        {/* Held together, the drawn sentence breaks into its three drawn lines. */}
        {message.replace('asked not', 'asked\u00A0not')}
      </Text>
    </View>
  );
}

/** A bar for each reveal of the month, filled while it is unspent. The words beside it say the same. */
export function RevealMeter({
  remaining,
  quota,
  isSpending = false,
}: {
  remaining: number;
  quota: number | null;
  /** Before a reveal: the bar about to be spent is green, as drawn. */
  isSpending?: boolean;
}) {
  const c = useColors();
  const bars = meterBars(remaining, quota);
  if (bars.length === 0) return null;
  return (
    <View style={styles.meter} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {bars.map((isLeft, bar) => (
        <View key={bar} style={[
            styles.bar,
            { borderColor: c.ink },
            isLeft && { backgroundColor: isSpending && bar === remaining - 1 ? c.services : c.ink },
          ]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  house: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingTop: LOCK_TOP,
    paddingHorizontal: 22,
    paddingBottom: 20,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    overflow: 'hidden',
  },
  shape: { position: 'absolute', top: 0, left: 0 },
  lock: { width: 60, height: 60, borderRadius: radius.card, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  centre: { textAlign: 'center' },
  houseTitle: { marginTop: 14 },
  // Drawn on one line that fills the house's inside; a phone's letters run a touch wider.
  houseWords: { marginTop: 6, marginHorizontal: -12 },
  houseAction: { alignSelf: 'stretch', marginTop: 16 },
  card: { padding: 20, borderRadius: radius.card, borderCurve: 'continuous' },
  // The link at the foot brings its own space.
  revealed: { paddingBottom: 8 },
  number: { marginTop: 10 },
  seen: { marginTop: 8, marginBottom: 18 },
  second: { marginBottom: 18 },
  left: { marginTop: 10 },
  find: { alignSelf: 'flex-start' },
  cardTitle: { marginTop: 16 },
  date: { marginTop: 8, marginBottom: 2 },
  cover: { marginTop: 14, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.segment, overflow: 'hidden' },
  plate: { width: 56, height: 56, borderRadius: radius.tile, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  meter: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 12, borderRadius: radius.pill, borderWidth: 1.5 },
});
