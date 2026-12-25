import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { YES_NO, digits, moneyText, percentText } from '@buybuild/utils/listing-form/post-inputs';
import { NumberField } from '@/features/ui/NumberField';
import { isCramped } from '@/features/estate/savedCards';
import { ChoiceGroup, Field, FieldError, type FieldsProps } from '../../fields';
import { Block, PalePanel } from '../../parts';
import { plainNumber } from '../../rowValues';

/**
 * A sale of commercial space or land that already has a tenant, or the
 * return a buyer can expect (the website's CommercialTerms). Asked of nothing
 * else, so a home's price step is unchanged.
 */
export function TenantBlock({ draft, errors, update }: FieldsProps) {
  const ask = branchAsks(draft);
  if (!ask.preLease) return null;
  const question = ask.land ? 'Is it leased out now?' : 'Is it already rented out to a tenant?';

  return (
    <Block title={question} isOptional>
      <PalePanel>
        <ChoiceGroup
          legend={question}
          isLegendHidden
          isSegmented
          options={YES_NO}
          value={draft.isPreLeased}
          onChange={(isPreLeased) => update({ isPreLeased })}
        />
        {draft.isPreLeased === 'yes' ? (
          <>
            <View style={styles.field}>
              <NumberField
                label="Current tenant pays a month"
                hasDecimals
                value={plainNumber(draft.currentLeaseRent)}
                onChangeText={(text) => update({ currentLeaseRent: moneyText(text) })}
                hasError={Boolean(errors.currentLeaseRent)}
              />
              <FieldError message={errors.currentLeaseRent} />
            </View>
            <Field
              label="Years left on the lease"
              keyboardType="number-pad"
              value={draft.leaseYearsRemaining}
              onChangeText={(text) => update({ leaseYearsRemaining: digits(text, 2) })}
              suffix="years"
              error={errors.leaseYearsRemaining}
            />
          </>
        ) : null}
        {draft.isPreLeased === 'no' && ask.roi ? (
          <Field
            label="Expected return (% a year)"
            keyboardType="decimal-pad"
            placeholder="7.5"
            value={draft.expectedRoi}
            onChangeText={(text) => update({ expectedRoi: percentText(text) })}
            suffix="%"
            hint="From 0 to 20."
            error={errors.expectedRoi}
          />
        ) : null}
      </PalePanel>
    </Block>
  );
}

/** A commercial lease's own terms. */
export function LeaseBlock({ draft, errors, update }: FieldsProps) {
  const { width, fontScale } = useWindowDimensions();
  // Half a narrow row, or large text, leaves the number no room beside its unit.
  const isStacked = isCramped(width, fontScale);
  return (
    <Block title="The lease" isOptional>
      <PalePanel>
        <View style={isStacked ? styles.stack : styles.row}>
          <View style={isStacked ? styles.field : styles.half}>
            <NumberField
              label="Lease length"
              kind="number"
              unit={{ label: 'years' }}
              value={draft.leaseDuration}
              onChangeText={(text) => update({ leaseDuration: digits(text, 2) })}
              hasError={Boolean(errors.leaseDuration)}
            />
            <FieldError message={errors.leaseDuration} />
          </View>
          <View style={isStacked ? styles.field : styles.half}>
            <NumberField
              label="Yearly rent increase"
              kind="number"
              hasDecimals
              unit={{ label: '%' }}
              value={draft.rentEscalation}
              onChangeText={(text) => update({ rentEscalation: percentText(text) })}
              hasError={Boolean(errors.rentEscalation)}
            />
            <FieldError message={errors.rentEscalation} />
          </View>
        </View>
        <ChoiceGroup
          legend="DG and UPS charges included in rent"
          isSubLegend
          isSegmented
          options={YES_NO}
          value={draft.isDgUpsIncluded}
          onChange={(isDgUpsIncluded) => update({ isDgUpsIncluded })}
        />
      </PalePanel>
    </Block>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  half: { flex: 1, gap: 8 },
  stack: { gap: 18 },
});
