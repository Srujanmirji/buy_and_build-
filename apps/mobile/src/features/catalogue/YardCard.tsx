import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { EnquireTarget } from '@/features/marketplace/enquiry';
import { Button } from '@/features/ui/Button';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { ShelfCard } from './grouping';
import { enquireAction, openCard } from './ShelfCards';
import { isEstimate, shelfNote, shelfPrice } from './shelfLayout';

/** Past this text size a long word ("Cement") no longer fits beside a price and Enquire on a narrow phone. */
const YARD_STACK_FROM_SCALE = 1.15;

interface YardCardProps {
  cards: readonly ShelfCard[];
  pincode: string;
  onEnquire: (target: EnquireTarget) => void;
}

/** What the home opens on: a few prices on a dark board, each with its button. */
export function YardCard({ cards, pincode, onEnquire }: YardCardProps) {
  const c = useColors();
  const isStacked = useWindowDimensions().fontScale > YARD_STACK_FROM_SCALE;
  return (
    <View style={[styles.card, { backgroundColor: c.board }]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[textStyles.heading, styles.title, { color: c.onBoard }]}>
          Today at the yard
        </Text>
        <Text style={[textStyles.note, { color: c.onBoard }]}>Near {pincode}</Text>
      </View>
      {cards.map((card, index) => (
        <View key={card.group.id} style={[isStacked ? styles.stacked : styles.row, index > 0 && { borderTopWidth: 1, borderTopColor: c.boardLine }]}>
          <Material card={card} pincode={pincode} isStacked={isStacked} />
          <Enquire card={card} pincode={pincode} onEnquire={onEnquire} />
        </View>
      ))}
    </View>
  );
}

function Material({ card, pincode, isStacked }: { card: ShelfCard; pincode: string; isStacked: boolean }) {
  const c = useColors();
  const { price, caption } = shelfPrice(card, pincode);
  const isOurs = price !== undefined && isEstimate(card);
  // With no price, the row says why.
  const detail = price ? caption : shelfNote(card, pincode, false);
  return (
    <Pressable
      onPress={() => openCard(card)}
      accessibilityRole="button"
      accessibilityLabel={[card.name, price, detail, isOurs && 'estimated price'].filter(Boolean).join(', ')}
      style={({ pressed }) => [isStacked ? styles.materialStacked : styles.material, pressed && styles.pressed]}
    >
      <View style={!isStacked && styles.name}>
        <Text style={[textStyles.rowTitle, { color: c.onBoard }]}>{card.name}</Text>
        {detail ? <Text style={[textStyles.note, { color: c.onBoardMuted }]}>{detail}</Text> : null}
      </View>
      {price ? (
        <View>
          <Text style={[textStyles.price, { color: c.onBoard }]}>{price}</Text>
          {isOurs ? <Text style={[textStyles.note, { color: c.onBoardMuted }]}>Estimated</Text> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

function Enquire(props: { card: ShelfCard; pincode: string; onEnquire: (target: EnquireTarget) => void }) {
  const action = enquireAction(props);
  return action ? <Button size="pill" {...action} /> : null;
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4, borderRadius: radius.card, borderCurve: 'continuous' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, marginBottom: 4 },
  title: { flexGrow: 1 },
  row: { minHeight: 63, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  // Large text: the name has the whole width, with the price and then the button under it.
  stacked: { flexDirection: 'column', gap: 8, paddingVertical: 12 },
  materialStacked: { minHeight: 48, gap: 2 },
  material: { flex: 1, minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 2 },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 104 },
  pressed: { opacity: 0.75 },
});
