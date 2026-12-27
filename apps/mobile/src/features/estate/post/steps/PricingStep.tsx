import { StyleSheet, Text, View } from 'react-native';
import { formatINR, formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { ratePerSqft } from '@buybuild/utils/listing-form/post-property';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { DraftStep } from '../draftFlow';
import { MoneyField, type FieldsProps } from '../fields';
import { Block } from '../parts';
import { LeasePricing } from './pricing/LeasePricing';
import { PgCharges } from './pricing/PgCharges';
import { RentPricing } from './pricing/RentPricing';
import { SalePricing } from './pricing/SalePricing';
import { Extras, Negotiable } from './pricing/terms';
import { perSqft } from './pricing/totals';

/**
 * Price and terms (mobile posting M2 and M3): the website's PricingStep for
 * every kind, for rent or sale. A PG prices its rooms on the details step, so
 * here it is asked only its charges and about brokers. Rupees are typed; the
 * shared request mapping sends them as whole paise.
 */
export function PricingStep({ onEdit, ...fields }: FieldsProps & { onEdit: (to: DraftStep) => void }) {
  const { draft } = fields;
  if (draft.propertyType === 'pg') return <PgCharges {...fields} onRooms={() => onEdit('details')} />;
  const Terms = draft.purpose === 'sale' ? SalePricing : branchAsks(draft).commercialRent ? LeasePricing : RentPricing;
  return (
    <>
      <PriceCard {...fields} />
      <Terms {...fields} />
    </>
  );
}

function PriceCard(fields: FieldsProps) {
  const c = useColors();
  const { draft, errors, update } = fields;
  const isSale = draft.purpose === 'sale';
  const price = parseRupeesToPaise(draft.price);
  const rate = ratePerSqft(draft);

  return (
    <Block>
      <View style={styles.price}>
        <MoneyField
          label={isSale ? 'Asking price' : 'Rent, a month'}
          placeholder={isSale ? '45,00,000' : '15,000'}
          value={draft.price}
          onChangeText={(text) => update({ price: text })}
          error={errors.price}
        />
        {isSale && price !== null ? (
          <View style={styles.read}>
            <Text style={[textStyles.price, { color: c.ink }]}>{formatPropertyPrice(price)}</Text>
            {rate === null ? null : <Text style={[textStyles.bodySmall, { color: c.muted }]}>{formatINR(rate * 100)} a sq ft</Text>}
          </View>
        ) : null}
        {!isSale && draft.category === 'commercial' && perSqft(draft, draft.price) ? (
          <Text style={[textStyles.bodySmall, { color: c.muted }]}>{perSqft(draft, draft.price)}</Text>
        ) : null}
      </View>
      {isSale ? null : (
        <View>
          <Negotiable {...fields} />
          <Extras {...fields} />
        </View>
      )}
    </Block>
  );
}

const styles = StyleSheet.create({
  price: { gap: 10 },
  read: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
});
