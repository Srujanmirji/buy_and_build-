import { brokerageText, isAgentOrBuilder } from '@buybuild/utils/listing-form/post-inputs';
import { Field, type FieldsProps } from '../../fields';
import { SheetRow } from '../../SheetRow';

/** Brokerage from an agent or builder. An owner turns agents away on the review step instead. */
export function BrokerageRow({ draft, errors, update }: FieldsProps) {
  if (!isAgentOrBuilder(draft)) return null;
  return (
    <SheetRow title="Brokerage" value={draft.brokerage && `${draft.brokerage}%`} error={errors.brokerage}>
      <Field
        label="Brokerage (%)"
        keyboardType="decimal-pad"
        placeholder="1.5"
        value={draft.brokerage}
        onChangeText={(text) => update({ brokerage: brokerageText(text) })}
        suffix="%"
        hint="A percent of the price, from 0 to 10."
        error={errors.brokerage}
        isOptional
      />
    </SheetRow>
  );
}
