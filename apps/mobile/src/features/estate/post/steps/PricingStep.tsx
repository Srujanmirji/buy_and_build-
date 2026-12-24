import { StyleSheet, Text, View } from 'react-native';
import { formatINR, formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { moneyText } from '@buybuild/utils/listing-form/post-inputs';
import { ratePerSqft } from '@buybuild/utils/listing-form/post-property';
import { NumberField } from '@/features/ui/NumberField';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError, type FieldsProps } from '../fields';
import { plainNumber } from '../rowValues';
import { LeasePricing } from './pricing/LeasePricing';
import { PgCharges } from './pricing/PgCharges';
import { RentPricing } from './pricing/RentPricing';
import { SalePricing } from './pricing/SalePricing';

/** How far the price card reaches up into the header; the wizard leaves it that much tint. */
export const PRICING_LIFT = 64;

/**
 * Price and terms (mobile posting M2 and M3): the website's PricingStep for
 * every kind, for rent or sale. A PG prices its rooms on the details step, so
 * here it is asked only its charges and about brokers. Rupees are typed; the
 * shared request mapping sends them as whole paise.
 */
export function PricingStep(fields: FieldsProps) {
  const { draft } = fields;
  if (draft.propertyType === 'pg') return <PgCharges {...fields} />;
  const Terms = draft.purpose === 'sale' ? SalePricing : branchAsks(draft).commercialRent ? LeasePricing : RentPricing;
  return (
    <>
      <PriceCard {...fields} />
      <View style={styles.terms}>
        <Terms {...fields} />
      </View>
    </>
  );
}

function PriceCard({ draft, errors, update }: FieldsProps) {
  const c = useColors();
  const isSale = draft.purpose === 'sale';
  const price = parseRupeesToPaise(draft.price);
  const rate = ratePerSqft(draft);
  const readable = price === null ? null : formatPropertyPrice(price);

  return (
    <OverlapCard lift={PRICING_LIFT}>
      <View style={styles.price}>
        <NumberField
          label={isSale ? 'Asking price' : 'Monthly rent'}
          hasDecimals
          placeholder={isSale ? '45,00,000' : '15,000'}
          value={plainNumber(draft.price)}
          onChangeText={(text) => update({ price: moneyText(text) })}
          // A sale's price is drawn large with the rate beside it; a rent's is one quiet line.
          readable={isSale ? (readable ?? undefined) : undefined}
          readableNote={rate === null ? undefined : `About ${formatINR(rate * 100)} per sq ft`}
          hasError={Boolean(errors.price)}
        />
        {!isSale && readable ? <Text style={[textStyles.note, { color: c.muted }]}>{`${readable} a month`}</Text> : null}
        <FieldError message={errors.price} />
      </View>
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  price: { gap: 8 },
  terms: { marginTop: 32, gap: 28 },
});
