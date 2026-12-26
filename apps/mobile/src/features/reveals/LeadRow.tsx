import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReceivedContactReveal } from '@buybuild/contracts/types';
import { leadStatusLabel, shortTitle } from '@/features/estate/myListings';
import { Badge, type BadgeProps } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { postedAgo } from '@/lib/dates';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { leadSubjectLine } from './contactState';

/** New stands out, a planned visit is good news, the rest is grey. */
const TONES: Record<ReceivedContactReveal['status'], BadgeProps['tone']> = {
  new: 'tint',
  called: 'neutral',
  visit_planned: 'good',
  closed: 'neutral',
};

export interface LeadRowProps {
  lead: ReceivedContactReveal;
  onOpen: () => void;
}

/** What a lead says about itself, whichever way it is drawn. */
function wordsFor(lead: ReceivedContactReveal) {
  const name = lead.buyerName ?? 'Name not given';
  const ago = postedAgo(lead.revealedAt, new Date());
  const when = ago && `${ago.charAt(0).toUpperCase()}${ago.slice(1)}`;
  const status = leadStatusLabel(lead.status);
  const subject = shortTitle(lead.subjectName) || lead.subjectCode;
  const message = lead.kind === 'enquiry' ? lead.message : null;
  return {
    name,
    when,
    status,
    subject,
    message,
    /** A buyer with no name is told apart by what they asked about. */
    callLabel: lead.buyerName
      ? `Call ${lead.buyerName}`
      : `Call the person who asked about ${subject}`,
    openLabel: [name, leadSubjectLine(lead), status, when].filter(Boolean).join(', '),
    openHint: message ? 'Opens their message, status and note' : 'Opens status and note',
  };
}

/** They agreed the owner sees their name and number, so Call dials them. */
const call = (lead: ReceivedContactReveal) => void Linking.openURL(`tel:${lead.buyerPhone}`);

/** The buyer's first letter, or a person when they gave no name. */
function Face({ name }: { name: string | null | undefined }) {
  const c = useColors();
  return (
    <View
      style={[styles.face, { backgroundColor: c.tint }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {name ? (
        <Text style={[textStyles.price, { color: c.ink }]} maxFontSizeMultiplier={1.4}>
          {name.charAt(0).toUpperCase()}
        </Text>
      ) : (
        <Icon name="user" size={21} color={c.ink} />
      )}
    </View>
  );
}

function Message({ text, isTinted = false }: { text: string; isTinted?: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.message, { backgroundColor: isTinted ? c.tint : c.surface }]}>
      {/* Cut short here; the lead's sheet has all of it. */}
      <Text style={[textStyles.body, { color: c.ink }]} numberOfLines={2}>
        {text}
      </Text>
    </View>
  );
}

/** The newest lead nobody has called, on its own card with the main Call button. */
export function LeadFeature({ lead, onOpen }: LeadRowProps) {
  const c = useColors();
  const words = wordsFor(lead);
  return (
    <View style={[styles.feature, { backgroundColor: c.page }]}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={words.openLabel}
        accessibilityHint={words.openHint}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <View style={styles.featureTop}>
          <Badge label={words.status} tone={TONES[lead.status]} />
          <Text style={[textStyles.note, styles.grow, { color: c.muted }]}>{words.when}</Text>
          <Text style={[textStyles.labelSmall, styles.open, { color: c.ink }]}>Open</Text>
        </View>
        <View style={styles.featureWho}>
          <Face name={lead.buyerName} />
          <View style={styles.grow}>
            <Text style={[textStyles.titleSmall, { color: c.ink }]}>{words.name}</Text>
            <Text style={[textStyles.body, { color: c.muted }]}>{words.subject}</Text>
          </View>
        </View>
        {words.message ? <Message text={words.message} isTinted /> : null}
      </Pressable>
      <Button
        label={lead.buyerName ? `Call ${lead.buyerName}` : 'Call'}
        icon="phone"
        accessibilityLabel={words.callLabel}
        onPress={() => call(lead)}
      />
    </View>
  );
}

/**
 * One lead in a white card of them. The rows are drawn one by one, each a slice
 * of the card, so a long list stays virtualised.
 */
export function LeadRow({
  lead,
  onOpen,
  isFirst,
  isLast,
  hasMessage = false,
}: LeadRowProps & {
  isFirst: boolean;
  isLast: boolean;
  /** The Leads list previews an enquiry's message; the Sell tab does not. */
  hasMessage?: boolean;
}) {
  const c = useColors();
  const words = wordsFor(lead);
  return (
    <View
      style={[
        styles.slice,
        { backgroundColor: c.page },
        isFirst && styles.first,
        isLast && styles.last,
      ]}
    >
      <View style={[styles.inner, !isFirst && [styles.rule, { borderColor: c.line }]]}>
        <View style={styles.row}>
          <Pressable
            onPress={onOpen}
            accessibilityRole="button"
            accessibilityLabel={words.openLabel}
            accessibilityHint={words.openHint}
            style={({ pressed }) => [styles.who, pressed && styles.pressed]}
          >
            <Face name={lead.buyerName} />
            <View style={styles.grow}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{words.name}</Text>
              <Text style={[textStyles.note, { color: c.muted }]}>{words.subject}</Text>
              <View style={styles.status}>
                <Badge label={words.status} tone={TONES[lead.status]} />
                {words.when ? (
                  <Text style={[textStyles.note, { color: c.muted }]}>{words.when}</Text>
                ) : null}
              </View>
            </View>
          </Pressable>
          <Button
            label="Call"
            size="pill"
            variant="soft"
            accessibilityLabel={words.callLabel}
            onPress={() => call(lead)}
          />
        </View>
        {hasMessage && words.message ? (
          // Tapping the cut-short words opens the rest; the button above already says so.
          <Pressable
            onPress={onOpen}
            accessible={false}
            style={({ pressed }) => [styles.under, pressed && styles.pressed]}
          >
            <Message text={words.message} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const FACE = 44;

const styles = StyleSheet.create({
  feature: { padding: 14, gap: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  featureTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  featureWho: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  open: { textDecorationLine: 'underline' },
  grow: { flex: 1 },
  face: {
    width: FACE,
    height: FACE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slice: { paddingHorizontal: 14 },
  first: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  last: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  inner: { paddingVertical: 14 },
  rule: { borderTopWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  who: { flex: 1, minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 12 },
  status: {
    marginTop: 6,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
    rowGap: 4,
  },
  // Lines the message up with the words, past the circle.
  under: { marginLeft: FACE + 12 },
  message: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopLeftRadius: 4,
    borderTopRightRadius: radius.control,
    borderBottomLeftRadius: radius.control,
    borderBottomRightRadius: radius.control,
  },
  pressed: { opacity: 0.75 },
});
