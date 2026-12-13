import { brokerageText, isAgentOrBuilder } from '@buybuild/utils/listing-form/post-inputs';
import { Field, Subhead, type FieldsProps } from '../../fields';

/** Brokerage from an agent or builder. An owner turns agents away on the review step instead. */
export function Brokers({ draft, errors, update }: FieldsProps) {
  if (!isAgentOrBuilder(draft)) return null;
  return (
    <>
      <Subhead>Brokers</Subhead>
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
    </>
  );
}
