import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { DEPOSIT_OPTIONS, moneyText } from '@buybuild/utils/listing-form/post-inputs';
import { depositFor, depositMonthsOf } from '@buybuild/utils/listing-form/post-terms';
import { ChoiceGroup, Field, type FieldsProps } from '../../fields';

/** A rental's deposit: typed in rupees, or picked as months of the rent. */
export function DepositFields({ draft, errors, update }: FieldsProps) {
  const price = parseRupeesToPaise(draft.price);
  return (
    <>
      <Field
        label="Security deposit"
        prefix="₹"
        keyboardType="decimal-pad"
        value={draft.deposit}
        onChangeText={(text) => update({ deposit: moneyText(text) })}
        error={errors.deposit}
      />
      {price !== null ? (
        <ChoiceGroup
          legend="Deposit in months of rent"
          isSubLegend
          isSegmented
          options={DEPOSIT_OPTIONS}
          // The one that matches the deposit typed, if any: the rupees stay the answer.
          value={depositMonthsOf(draft.price, draft.deposit)}
          onChange={(months) => update({ deposit: depositFor(price, Number(months)) })}
        />
      ) : null}
    </>
  );
}
