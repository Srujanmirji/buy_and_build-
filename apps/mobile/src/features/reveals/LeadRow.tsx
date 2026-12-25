import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReceivedContactReveal } from '@buybuild/contracts/types';
import { leadStatusLabel, shortTitle } from '@/features/estate/myListings';
import { Badge, type BadgeProps } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { postedAgo } from '@/lib/dates';
import { useColors } from '@/lib/useColors';
import { fonts, minTouch, radius, shadows, textStyles } from '@/lib/theme';
import { leadSubjectLine } from './contactState';

/** Page 2's width for Call beside a lead. */
const CALL_WIDTH = 104;

/** New is navy; where the owner is with it is pale blue; finished is grey. */
const TONES: Record<ReceivedContactReveal['status'], BadgeProps['tone']> = {
  new: undefined,
  called: 'properties',
  visit_planned: 'properties',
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
    callLabel: lead.buyerName ? `Call ${lead.buyerName}` : `Call the person who asked about ${subject}`,
    openLabel: [name, leadSubjectLine(lead), status, when].filter(Boolean).join(', '),
    openHint: message ? 'Opens their message, status and note' : 'Opens status and note',
  };
}

/** They agreed the owner sees their name and number, so Call dials them. */
const call = (lead: ReceivedContactReveal) => void Linking.openURL(`tel:${lead.buyerPhone}`);

function Message({ text }: { text: string }) {
  const c = useColors();
  return (
    <View style={[styles.message, { backgroundColor: c.propertiesPale }]}>
      {/* Cut short here; the lead's sheet has all of it. */}
      <Text style={[textStyles.body, styles.quote, { color: c.ink }]} numberOfLines={2}>
        “{text}”
      </Text>
    </View>
  );
}

/** The newest lead nobody has called, on its own floating card with an orange Call. */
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
          {words.when ? (
            <Text style={[textStyles.note, { color: c.muted }]}>{words.when}</Text>
          ) : null}
        </View>
        <Text style={[textStyles.title, styles.featureName, { color: c.ink }]}>{words.name}</Text>
        <Text style={[textStyles.body, { color: c.ink }]}>{words.subject}</Text>
        {words.message ? <Message text={words.message} /> : null}
      </Pressable>
      <View style={styles.featureCall}>
        <Button
          label={lead.buyerName ? `Call ${lead.buyerName}` : 'Call'}
          icon="phone"
          size="small"
          isStretched
          accessibilityLabel={words.callLabel}
          onPress={() => call(lead)}
        />
      </View>
    </View>
  );
}

/**
 * One lead in a bordered card of them. The rows are drawn one by one, each with
 * its share of the border, so a long list stays virtualised.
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
        { backgroundColor: c.page, borderColor: c.line },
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
            style={({ pressed }) => [styles.words, pressed && styles.pressed]}
          >
            <Text style={[textStyles.heading, { color: c.ink }]}>{words.name}</Text>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words.subject}</Text>
            <View style={styles.status}>
              <Badge label={words.status} tone={TONES[lead.status]} />
              {words.when ? (
                <Text style={[textStyles.note, { color: c.muted }]}>{words.when}</Text>
              ) : null}
            </View>
          </Pressable>
          <View style={styles.call}>
            <Button
              label="Call"
              icon="phone"
              size="pill"
              isStretched
              variant="secondary"
              accessibilityLabel={words.callLabel}
              onPress={() => call(lead)}
            />
          </View>
        </View>
        {hasMessage && words.message ? (
          // Tapping the cut-short words opens the rest; the button above already says so.
          <Pressable onPress={onOpen} accessible={false} style={({ pressed }) => pressed && styles.pressed}>
            <Message text={words.message} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  feature: { padding: 18, borderRadius: radius.card, borderCurve: 'continuous', boxShadow: shadows.card },
  featureTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  featureName: { marginTop: 10 },
  featureCall: { marginTop: 14 },
  slice: { paddingHorizontal: 16, borderLeftWidth: 1, borderRightWidth: 1 },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  last: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
  },
  inner: { paddingTop: 14, paddingBottom: 16 },
  rule: { borderTopWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1, minHeight: minTouch },
  status: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  // The button keeps its own width where large text needs more than drawn.
  call: { minWidth: CALL_WIDTH },
  message: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopLeftRadius: 4,
    borderTopRightRadius: radius.control,
    borderBottomLeftRadius: radius.control,
    borderBottomRightRadius: radius.control,
  },
  quote: { fontFamily: fonts.medium },
  pressed: { opacity: 0.75 },
});
