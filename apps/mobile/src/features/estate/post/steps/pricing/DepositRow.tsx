import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { DEPOSIT_OPTIONS, moneyText } from '@buybuild/utils/listing-form/post-inputs';
import { depositFor, depositMonthsOf } from '@buybuild/utils/listing-form/post-terms';
import { ChoiceGroup, Field, type FieldsProps } from '../../fields';
import { SheetRow, moneyValue } from '../../SheetRow';

/** A rental's deposit: typed in rupees, or picked as months of the rent. */
export function DepositRow({ draft, errors, update }: FieldsProps) {
  const price = parseRupeesToPaise(draft.price);
  return (
    <SheetRow title="Security deposit" value={moneyValue(draft.deposit)} error={errors.deposit}>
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
          options={DEPOSIT_OPTIONS}
          // The chip that matches the deposit typed, if any: the rupees stay the answer.
          value={depositMonthsOf(draft.price, draft.deposit)}
          onChange={(months) => update({ deposit: depositFor(price, Number(months)) })}
          isOptional
        />
      ) : null}
    </SheetRow>
  );
}
