import { Linking, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { SellerEnquiry } from '@buybuild/contracts/types';
import { formatPhone } from '@buybuild/utils/formatters';
import { useBlockedGate } from '@/features/account/BlockedSheet';
import { Badge, type BadgeProps } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { radius, shadows, stackFromScale, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import {
  ENQUIRY_STATUSES,
  enquiryActions,
  enquiryWhen,
  quantityWords,
  type EnquiryStatus,
} from './enquiries';
import { useSetEnquiryStatus } from './useSeller';

/** New is navy, called is pale amber, closed is grey. */
const TONES: Record<EnquiryStatus, BadgeProps['tone']> = {
  new: undefined,
  called: 'materials',
  closed: 'neutral',
};

/** Page 2's width for the buttons beside an enquiry. */
const ACTIONS_WIDTH = 118;

function wordsFor(enquiry: SellerEnquiry) {
  const quantity = quantityWords(enquiry.quantity, enquiry.unit);
  return {
    name: enquiry.buyerName ?? 'Name not given',
    product: enquiry.productName ?? 'General enquiry',
    quantity,
    line: quantity ? `${quantity} for ${enquiry.pincode}` : `For ${enquiry.pincode}`,
    status: ENQUIRY_STATUSES.find((each) => each.id === enquiry.status)?.label ?? enquiry.status,
    when: enquiryWhen(enquiry.createdAt, new Date()),
    /** A buyer with no name is told apart by what they asked about. */
    who: enquiry.buyerName ?? `the buyer asking about ${enquiry.productName ?? 'your shop'}`,
  };
}

/** They sent the enquiry to be called back, so Call dials them. */
const call = (enquiry: SellerEnquiry) => void Linking.openURL(`tel:${enquiry.buyerPhone}`);

/** The buyer's own words, as plain text. */
function Message({ text }: { text: string }) {
  const c = useColors();
  return (
    <View style={[styles.message, { backgroundColor: c.materialsPale }]}>
      <Text style={[textStyles.bodySmall, { color: c.ink }]}>“{text}”</Text>
    </View>
  );
}

/** The buttons that move an enquiry on, each busy on its own, with the server's words when it refuses. */
function useActions(enquiry: SellerEnquiry, isFeature: boolean) {
  const mark = useSetEnquiryStatus();
  const gate = useBlockedGate();
  const words = wordsFor(enquiry);
  const buttons = enquiryActions(enquiry.status, isFeature).map((action) => (
    <Button
      key={action.status}
      label={action.label}
      variant="quiet"
      size="pill"
      isStretched
      accessibilityLabel={`${action.label}: ${words.who}`}
      isLoading={mark.isPending && mark.variables.status === action.status}
      disabled={mark.isPending && mark.variables.status !== action.status}
      onPress={() => {
        if (!mark.isPending && !gate.stop()) mark.mutate({ enquiryId: enquiry.id, status: action.status });
      }}
    />
  ));
  return { buttons, error: mark.error?.message, blockedSheet: gate.sheet };
}

function Problem({ message }: { message: string | undefined }) {
  const c = useColors();
  useAnnounce(message ?? '');
  return message ? (
    <Text
      style={[textStyles.note, styles.problem, { color: c.danger }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      {message}
    </Text>
  ) : null;
}

/** The newest enquiry nobody has called, on its own floating card with an orange Call. */
export function EnquiryFeature({ enquiry }: { enquiry: SellerEnquiry }) {
  const c = useColors();
  const words = wordsFor(enquiry);
  const { buttons, error, blockedSheet } = useActions(enquiry, true);
  return (
    <View style={[styles.feature, { backgroundColor: c.page }]}>
      <View style={styles.top}>
        <Badge label={words.status} tone={TONES[enquiry.status]} />
        <Text style={[textStyles.note, { color: c.muted }]}>{words.when}</Text>
      </View>
      {words.quantity ? (
        <View style={styles.amount}>
          <Text style={[textStyles.headline, { color: c.ink }]}>{words.quantity}</Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>for {enquiry.pincode}</Text>
        </View>
      ) : null}
      <Text style={[textStyles.label, !words.quantity && styles.gap, { color: c.ink }]}>
        {words.product}
      </Text>
      {words.quantity ? null : (
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words.line}</Text>
      )}
      {enquiry.message ? <Message text={enquiry.message} /> : null}
      <Text style={[textStyles.rowTitle, styles.name, { color: c.ink }]}>{words.name}</Text>
      <Text style={[textStyles.body, { color: c.ink }]} selectable>
        {formatPhone(enquiry.buyerPhone)}
      </Text>
      <View style={styles.call}>
        <Button
          label={enquiry.buyerName ? `Call ${enquiry.buyerName}` : 'Call'}
          icon="phone"
          accessibilityLabel={`Call ${words.who}`}
          onPress={() => call(enquiry)}
        />
      </View>
      <View style={styles.pair}>
        {buttons.map((button) => (
          <View key={button.key} style={styles.half}>
            {button}
          </View>
        ))}
      </View>
      <Problem message={error} />
      {blockedSheet}
    </View>
  );
}

/**
 * One enquiry in a bordered card of them. Rows are drawn one by one, each with
 * its share of the border, so a long list stays virtualised.
 */
export function EnquiryRow({
  enquiry,
  isFirst,
  isLast,
}: {
  enquiry: SellerEnquiry;
  isFirst: boolean;
  isLast: boolean;
}) {
  const c = useColors();
  const words = wordsFor(enquiry);
  const { buttons, error, blockedSheet } = useActions(enquiry, false);
  // With large text the buttons would squeeze the words to a sliver, so they go under them.
  const isStacked = useWindowDimensions().fontScale > stackFromScale;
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
        <View style={[styles.row, isStacked && styles.stacked]}>
          <View style={!isStacked && styles.words}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{words.name}</Text>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words.product}</Text>
            <Text style={[textStyles.bodySmall, { color: c.muted }]}>{words.line}</Text>
            <View style={styles.status}>
              <Badge label={words.status} tone={TONES[enquiry.status]} />
              <Text style={[textStyles.note, { color: c.muted }]}>{words.when}</Text>
            </View>
          </View>
          <View style={styles.actions}>
            {enquiry.status === 'closed' ? null : (
              <Button
                label="Call"
                icon="phone"
                size="pill"
                isStretched
                variant="secondary"
                accessibilityLabel={`Call ${words.who}`}
                onPress={() => call(enquiry)}
              />
            )}
            {buttons}
          </View>
        </View>
        {enquiry.message ? <Message text={enquiry.message} /> : null}
        <Problem message={error} />
        {blockedSheet}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  feature: {
    padding: 18,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  amount: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 10,
  },
  gap: { marginTop: 12 },
  name: { marginTop: 14 },
  call: { marginTop: 14 },
  pair: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // One under the other where large text needs the width.
  half: { flexGrow: 1, flexBasis: 130 },
  slice: { paddingHorizontal: 16, borderLeftWidth: 1, borderRightWidth: 1 },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  last: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
  },
  inner: { paddingTop: 14, paddingBottom: 16 },
  rule: { borderTopWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  words: { flex: 1 },
  status: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  actions: { minWidth: ACTIONS_WIDTH, gap: 8 },
  message: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopLeftRadius: 4,
    borderTopRightRadius: radius.control,
    borderBottomLeftRadius: radius.control,
    borderBottomRightRadius: radius.control,
  },
  problem: { marginTop: 8 },
});
