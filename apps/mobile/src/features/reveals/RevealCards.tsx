import { useEffect, useState } from 'react';
import { Animated, Linking, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { IconRow } from '@/features/estate/IconRow';
import { NoteCard } from '@/features/estate/NoteCard';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { standardEase } from '@/lib/motion';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { InfoRow, RedNote } from './CardParts';
import {
  allowanceResetsOn,
  formatPhone,
  formatPhoneShort,
  revealErrorMessage,
} from './contactState';
import { ALREADY_YOURS, canSeeYou, limitTitle, meterBars, revealsLeft } from './revealWords';
import type { Contact } from './useContact';

/**
 * The cards of a number's states: shown, none left and refused. Only
 * `RevealedCard` is ever given a number, and only the answer to a reveal
 * (contact-gating rule).
 */

const FADE_MS = 200;
const NO_AGENTS = revealErrorMessage({ message: '', code: 'OWNER_PREFERS_NO_AGENTS' });

/** The number, once it has been asked for (board Revealed). */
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
    Animated.timing(shown, {
      toValue: 1,
      duration: FADE_MS,
      easing: standardEase,
      useNativeDriver: true,
    }).start();
  }, [shown]);
  const second = revealed.secondaryPhone;
  const card = [styles.card, { backgroundColor: c.page }];

  return (
    <Animated.View style={[styles.stack, { opacity: shown }]}>
      <View style={card}>
        {name ? <InfoRow letter={name.charAt(0).toUpperCase()} title={name} note={line} /> : null}
        {!name && line ? <Text style={[textStyles.note, { color: c.muted }]}>{line}</Text> : null}
        <Text
          style={[textStyles.display, { color: c.ink }]}
          selectable
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={displayMaxScale}
          accessibilityLabel={`Phone number ${formatPhone(revealed.phone)}`}
        >
          {formatPhoneShort(revealed.phone)}
        </Text>
        {revealed.wasAlreadyRevealed ? (
          <Text style={[textStyles.note, { color: c.muted }]}>{ALREADY_YOURS}</Text>
        ) : null}
        <View style={styles.actions}>
          <Button
            label="Message"
            variant="soft"
            onPress={() => void Linking.openURL(`sms:${revealed.phone}`)}
          />
          {/* A second number comes only with the first. */}
          {second ? (
            <Button
              label={`Also ${formatPhone(second)}`}
              variant="secondary"
              onPress={() => onCall(second)}
            />
          ) : null}
        </View>
      </View>
      <View style={[card, styles.linkLast]}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>
          {revealsLeft(revealed.revealsRemaining)}
        </Text>
        <RevealMeter remaining={revealed.revealsRemaining} quota={quota} tone={tone} />
        <Text style={[textStyles.note, { color: c.muted }]}>
          Opening this number again is always free.
        </Text>
        <View style={styles.find}>
          <TextLink label="Find it again in Account" onPress={onFind} />
        </View>
      </View>
      <NoteCard
        icon="people"
        title={canSeeYou(who)}
        message="They get your name and number, so they may call you first."
      />
    </Animated.View>
  );
}

/** None left this month (board RevealLimit). */
export function RevealLimitCard({
  quota,
  resetsAt,
  tone = 'properties',
}: {
  quota: number;
  resetsAt?: string;
  tone?: SectionTone;
}) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
        {limitTitle(quota)}
      </Text>
      <RevealMeter remaining={0} quota={quota} tone={tone} />
      <View style={styles.date}>
        <Icon name="calendar" size={20} color={c.accent} />
        <Text style={[textStyles.rowTitle, styles.fill, { color: c.ink }]}>
          They come back on {allowanceResetsOn(resetsAt, new Date())}
        </Text>
      </View>
      {/* An owner with a paid plan gives this number free. Only the server knows. */}
      <Text style={[textStyles.body, { color: c.muted }]}>
        Some owners let you see their number even now. If this one does not, we will tell you.
      </Text>
    </View>
  );
}

/** The server said no to this number (board RevealRefused): its reason, and what is left to do. */
export function RefusedCard({
  message,
  onLeave,
  onSimilar,
}: {
  message: string;
  /** Closes the sheet this stands in, before another page opens. */
  onLeave?: () => void;
  onSimilar?: () => void;
}) {
  const c = useColors();
  if (message !== NO_AGENTS) return <RedNote title={message} />;
  return (
    <View style={styles.stack}>
      <RedNote title="This owner deals only with buyers" message={message} />
      <SectionTitle title="What you can do instead" />
      <View style={[styles.rows, { backgroundColor: c.page }]}>
        <IconRow
          icon="people"
          title="Answer a buyer"
          note="See what buyers are looking for"
          onPress={() => {
            onLeave?.();
            router.push('/requirements/board');
          }}
        />
        {onSimilar ? (
          <IconRow
            icon="search"
            title="See other homes"
            note="Look at more like this one"
            onPress={() => {
              onLeave?.();
              onSimilar();
            }}
          />
        ) : null}
      </View>
    </View>
  );
}

/** A bar for each reveal of the month, filled while it is unspent. The words beside it say the same. */
export function RevealMeter({
  remaining,
  quota,
  tone,
  isSpending = false,
}: {
  remaining: number;
  quota: number | null;
  tone?: SectionTone;
  /** Before a reveal: the bar about to be spent is paler. */
  isSpending?: boolean;
}) {
  const own = useColors();
  const c = tone ? toneColors(tone) : own;
  const bars = meterBars(remaining, quota);
  if (bars.length === 0) return null;
  return (
    <View
      style={styles.meter}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {bars.map((isLeft, bar) => {
        const isNext = isSpending && bar === remaining - 1;
        return (
          <View
            key={bar}
            style={[
              styles.bar,
              { backgroundColor: isNext ? c.tintStrong : isLeft ? c.action : c.raised },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  card: { padding: 14, gap: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  rows: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  actions: { marginTop: 4, gap: 10 },
  // The link at the foot brings its own space.
  linkLast: { paddingBottom: 2 },
  find: { alignSelf: 'flex-start' },
  date: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fill: { flex: 1 },
  meter: { flexDirection: 'row', gap: 6, marginVertical: 4 },
  bar: { flex: 1, height: 10, borderRadius: radius.pill },
});
