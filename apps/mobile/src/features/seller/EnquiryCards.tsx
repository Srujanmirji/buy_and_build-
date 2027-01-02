import { Linking, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { SellerEnquiry } from '@buybuild/contracts/types';
import { formatPhone } from '@buybuild/utils/formatters';
import { useBlockedGate } from '@/features/account/BlockedSheet';
import { Badge, type BadgeProps } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { radius, stackFromScale, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import {
  ENQUIRY_STATUSES,
  enquiryActions,
  enquiryWhen,
  quantityWords,
  sendStatus,
  sendSummary,
  type EnquiryStatus,
} from './enquiries';
import { useSetEnquiryStatus } from './useSeller';

/** New is solid, called is the tint, closed is grey. */
const TONES: Record<EnquiryStatus, BadgeProps['tone']> = {
  new: 'solid',
  called: 'tint',
  closed: 'neutral',
};

/** The width of the buttons beside an enquiry. */
const ACTIONS_WIDTH = 118;

/** The rows of one send, from `bySend`. The first carries what they share: buyer, note, pincode and the id to mark. */
type Send = [SellerEnquiry, ...SellerEnquiry[]];

/** Told to the page once a mark is saved: the card itself may be gone by then, under a filter. */
type OnMarked = (status: EnquiryStatus, enquiryId: string, who: string) => void;

function wordsFor(rows: Send) {
  const [enquiry] = rows;
  const { products, about } = sendSummary(rows);
  const status = sendStatus(rows);
  const quantity = quantityWords(enquiry.quantity, enquiry.unit);
  return {
    name: enquiry.buyerName ?? 'Name not given',
    products,
    isSeveral: rows.length > 1,
    product: products[0]?.name,
    quantity: rows.length > 1 ? null : quantity,
    line: rows.length === 1 && quantity ? `${quantity} for ${enquiry.pincode}` : `For ${enquiry.pincode}`,
    status,
    statusLabel: ENQUIRY_STATUSES.find((each) => each.id === status)?.label ?? status,
    when: enquiryWhen(enquiry.createdAt, new Date()),
    /** A buyer with no name is told apart by what they asked about. */
    who: enquiry.buyerName ?? `the buyer asking about ${about ?? 'your shop'}`,
  };
}

/** Each product of a send with its quantity. */
function Products({ products }: { products: ReturnType<typeof sendSummary>['products'] }) {
  const c = useColors();
  return (
    <View style={styles.products}>
      {products.map(({ id, name, amount }) => (
        <View key={id} style={styles.product} accessible>
          <Text style={[textStyles.bodySmall, styles.productName, { color: c.ink }]}>{name}</Text>
          {amount ? <Text style={[textStyles.bodySmall, { color: c.ink }]}>{amount}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** They sent the enquiry to be called back, so Call dials them. */
const call = (enquiry: SellerEnquiry) => void Linking.openURL(`tel:${enquiry.buyerPhone}`);

/** The buyer's own words, as plain text. */
function Message({ text }: { text: string }) {
  const c = useColors();
  return (
    <View style={[styles.message, { backgroundColor: c.surface }]}>
      <Text style={[textStyles.bodySmall, { color: c.ink }]}>“{text}”</Text>
    </View>
  );
}

/** The buttons that move an enquiry on, each busy on its own, with the server's words when it refuses. */
function useActions(rows: Send, isFeature: boolean, onMarked: OnMarked) {
  const mark = useSetEnquiryStatus();
  const gate = useBlockedGate();
  const words = wordsFor(rows);
  const buttons = enquiryActions(words.status, isFeature).map((action) => (
    <Button
      key={action.status}
      label={action.label}
      variant="secondary"
      size="small"
      isStretched
      accessibilityLabel={`${action.label}: ${words.who}`}
      isLoading={mark.isPending && mark.variables.status === action.status}
      disabled={mark.isPending && mark.variables.status !== action.status}
      onPress={() => {
        if (mark.isPending || gate.stop()) return;
        // Not `mutate`'s own callback, which is dropped when the card leaves the list.
        mark.mutateAsync({ enquiryId: rows[0].id, status: action.status }).then(
          () => onMarked(action.status, rows[0].id, words.who),
          () => {}, // Said under the buttons, from `mark.error`.
        );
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

/** The newest enquiry nobody has called, with an orange Call. */
export function EnquiryFeature({ rows, onMarked }: { rows: Send; onMarked: OnMarked }) {
  const c = useColors();
  const [enquiry] = rows;
  const words = wordsFor(rows);
  const { buttons, error, blockedSheet } = useActions(rows, true, onMarked);
  return (
    <OverlapCard>
      <View style={styles.top}>
        <Badge label={words.statusLabel} tone={TONES[words.status]} />
        <Text style={[textStyles.note, { color: c.muted }]}>{words.when}</Text>
      </View>
      {words.quantity ? (
        <View style={styles.amount}>
          <Text style={[textStyles.headline, { color: c.ink }]}>{words.quantity}</Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>for {enquiry.pincode}</Text>
        </View>
      ) : null}
      <Text style={[textStyles.label, !words.quantity && styles.gap, { color: c.ink }]}>
        {words.isSeveral ? `${words.products.length} products` : words.product}
      </Text>
      {words.quantity ? null : (
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words.line}</Text>
      )}
      {words.isSeveral ? <Products products={words.products} /> : null}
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
    </OverlapCard>
  );
}

/** One send on its own white card. */
export function EnquiryRow({ rows, onMarked }: { rows: Send; onMarked: OnMarked }) {
  const c = useColors();
  const [enquiry] = rows;
  const words = wordsFor(rows);
  const { buttons, error, blockedSheet } = useActions(rows, false, onMarked);
  // With large text the buttons would squeeze the words to a sliver, so they go under them.
  const isStacked = useWindowDimensions().fontScale > stackFromScale;
  return (
    <OverlapCard>
        <View style={[styles.row, isStacked && styles.stacked]}>
          <View style={!isStacked && styles.words}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{words.name}</Text>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>
              {words.isSeveral ? `${words.products.length} products` : words.product}
            </Text>
            <Text style={[textStyles.bodySmall, { color: c.muted }]}>{words.line}</Text>
            <View style={styles.status}>
              <Badge label={words.statusLabel} tone={TONES[words.status]} />
              <Text style={[textStyles.note, { color: c.muted }]}>{words.when}</Text>
            </View>
          </View>
          <View style={styles.actions}>
            {words.status === 'closed' ? null : (
              <Button
                label="Call"
                icon="phone"
                size="small"
                isStretched
                variant="soft"
                accessibilityLabel={`Call ${words.who}`}
                onPress={() => call(enquiry)}
              />
            )}
            {buttons}
          </View>
        </View>
        {words.isSeveral ? <Products products={words.products} /> : null}
        {enquiry.message ? <Message text={enquiry.message} /> : null}
        <Problem message={error} />
        {blockedSheet}
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  amount: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 10,
  },
  gap: { marginTop: 12 },
  products: { marginTop: 10, gap: 6 },
  // A quantity goes under a long name when large text needs the width.
  product: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  productName: { flexShrink: 1 },
  name: { marginTop: 14 },
  call: { marginTop: 14 },
  pair: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // One under the other where large text needs the width.
  half: { flexGrow: 1, flexBasis: 130 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  words: { flex: 1 },
  status: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  actions: { minWidth: ACTIONS_WIDTH, gap: 8 },
  message: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  problem: { marginTop: 8 },
});
