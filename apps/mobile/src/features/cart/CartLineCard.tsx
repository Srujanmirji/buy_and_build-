import { StyleSheet, Text, View } from 'react-native';
import { formatINR } from '@buybuild/utils/formatters';
import { MaterialPhoto } from '@/features/catalogue/MaterialPhoto';
import { manyOf } from '@/features/marketplace/productWords';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { Stepper } from '@/features/ui/Stepper';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { PricedLine } from './cart';

const PHOTO = 84;

interface CartLineCardProps {
  line: PricedLine;
  setLineQuantity: (offerId: string, quantity: number, minOrderQty: number) => void;
  remove: (offerId: string) => void;
  /** Sent to checkout and not answered yet: nothing about it may change. */
  isLocked: boolean;
}

/** One product in the basket: its picture and price, how many, and what the line comes to. */
export function CartLineCard({ line: { sku, quantity, subtotalPaise }, setLineQuantity, remove, isLocked }: CartLineCardProps) {
  const c = useColors();
  const minimum = Math.max(1, sku.minOrderQty ?? 1);
  return (
    <OverlapCard>
      <View style={styles.top}>
        <View style={[styles.photo, { backgroundColor: c.tint }]}>
          <MaterialPhoto category={sku.category} imageUrl={sku.imageUrl} height={PHOTO} />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{sku.name}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{sku.brandName}</Text>
          <Text style={[textStyles.price, { color: c.ink }]}>{formatINR(sku.pricePaise)}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{`per ${sku.unit}, plus ${sku.gstRateBp / 100}% GST`}</Text>
        </View>
      </View>

      <View style={styles.bottom}>
        <Stepper
          label={`Quantity of ${sku.name}`}
          value={quantity}
          // One under the minimum takes the line out, which the note below says first.
          min={isLocked ? quantity : minimum - 1}
          max={isLocked ? quantity : undefined}
          onChange={(next) => setLineQuantity(sku.offerId, next, minimum)}
          valueText={{ shown: String(quantity), spoken: `${quantity} ${quantity === 1 ? sku.unit : manyOf(sku.unit)}` }}
        />
        <View style={styles.end}>
          <Text style={[textStyles.price, { color: c.ink }]}>{formatINR(subtotalPaise)}</Text>
          <RoundIconButton icon="trash" variant="plain" label={`Remove ${sku.name}`} isDisabled={isLocked} onPress={() => remove(sku.offerId)} />
        </View>
      </View>
      {quantity === minimum && minimum > 1 ? (
        <Text style={[textStyles.note, styles.note, { color: c.muted }]}>
          {`This shop sends ${minimum} ${manyOf(sku.unit)} or more. Going lower removes it.`}
        </Text>
      ) : null}
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: 12 },
  photo: { width: PHOTO, height: PHOTO, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  words: { flex: 1, gap: 1 },
  // The line's total goes under the stepper when large text needs the width.
  bottom: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  end: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center' },
  note: { marginTop: 8 },
});
