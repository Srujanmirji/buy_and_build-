import { View } from 'react-native';
import { branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { YES_NO, digits, moneyText, percentText } from '@buybuild/utils/listing-form/post-inputs';
import { CheckBox, ChoiceGroup, Field, Subhead, fieldStyles, type FieldsProps } from '../../fields';

/**
 * A sale of commercial space or land that already has a tenant, or the
 * return a buyer can expect (the website's CommercialTerms). Asked of nothing
 * else, so a home's price step is unchanged.
 */
export function CommercialTerms({ draft, errors, update }: FieldsProps) {
  const ask = branchAsks(draft);
  if (!ask.preLease) return null;

  return (
    <>
      <Subhead>Tenant and returns</Subhead>
      <ChoiceGroup
        legend={ask.land ? 'Is it leased out now?' : 'Is it already rented out to a tenant?'}
        options={YES_NO}
        value={draft.isPreLeased}
        onChange={(isPreLeased) => update({ isPreLeased })}
        isOptional
      />
      {draft.isPreLeased === 'yes' ? (
        <View style={fieldStyles.row}>
          <View style={fieldStyles.half}>
            <Field
              label="Current tenant pays a month"
              prefix="₹"
              keyboardType="decimal-pad"
              value={draft.currentLeaseRent}
              onChangeText={(text) => update({ currentLeaseRent: moneyText(text) })}
              error={errors.currentLeaseRent}
              isOptional
            />
          </View>
          <View style={fieldStyles.half}>
            <Field
              label="Years left on the lease"
              keyboardType="number-pad"
              value={draft.leaseYearsRemaining}
              onChangeText={(text) => update({ leaseYearsRemaining: digits(text, 2) })}
              suffix="years"
              error={errors.leaseYearsRemaining}
              isOptional
            />
          </View>
        </View>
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
          isOptional
        />
      ) : null}
    </>
  );
}

/** A commercial lease's own terms, at the top of the price step's "Rental terms". */
export function CommercialLeaseTerms({ draft, errors, update }: FieldsProps) {
  if (!branchAsks(draft).commercialRent) return null;

  return (
    <>
      <CheckBox label="Deposit is negotiable" checked={draft.isDepositNegotiable} onChange={(isDepositNegotiable) => update({ isDepositNegotiable })} />
      <View style={fieldStyles.row}>
        <View style={fieldStyles.half}>
          <Field
            label="Lease length"
            keyboardType="number-pad"
            value={draft.leaseDuration}
            onChangeText={(text) => update({ leaseDuration: digits(text, 2) })}
            suffix="years"
            error={errors.leaseDuration}
            isOptional
          />
        </View>
        <View style={fieldStyles.half}>
          <Field
            label="Yearly rent increase"
            keyboardType="decimal-pad"
            placeholder="5"
            value={draft.rentEscalation}
            onChangeText={(text) => update({ rentEscalation: percentText(text) })}
            suffix="%"
            error={errors.rentEscalation}
            isOptional
          />
        </View>
      </View>
      <ChoiceGroup
        legend="DG and UPS charges included in rent"
        options={YES_NO}
        value={draft.isDgUpsIncluded}
        onChange={(isDgUpsIncluded) => update({ isDgUpsIncluded })}
        isOptional
      />
    </>
  );
}
