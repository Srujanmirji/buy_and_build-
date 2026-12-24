import { FOOD_CHARGE_OPTIONS, PG_RENT_INCLUDES_OPTIONS, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { moneyText } from '@buybuild/utils/listing-form/post-inputs';
import { CheckGroup, ChoiceGroup, Field, Space, type FieldsProps } from '../../fields';
import { labelOf } from '../../rowValues';
import { MoneyRow, RowGroup, SheetRow, moneyValue } from '../../SheetRow';
import { BrokerageRow } from './BrokerageRow';

/**
 * A PG's price step (the website's PgCharges): its rent is per bed, set on the
 * details step, so this asks only what comes on top of it, or with it.
 */
export function PgCharges(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  const ask = livingAsks(draft);

  return (
    <>
      <Space size={28} />
      <CheckGroup legend="Rent includes" options={PG_RENT_INCLUDES_OPTIONS} values={draft.pgRentIncludes} onChange={(pgRentIncludes) => update({ pgRentIncludes })} />
      <Space size={44} />
      <RowGroup title="Other amounts">
        {ask.food ? (
          <SheetRow
            title="Food charges"
            value={(ask.foodAmount && moneyValue(draft.foodCharge)) || labelOf(FOOD_CHARGE_OPTIONS, draft.foodCharges)}
            error={errors.foodCharge}
          >
            <ChoiceGroup
              legend="Food charges"
              options={FOOD_CHARGE_OPTIONS}
              value={draft.foodCharges}
              onChange={(foodCharges) => update({ foodCharges })}
              isLegendHidden
            />
            {ask.foodAmount ? (
              <Field
                label="Food, a month"
                prefix="₹"
                keyboardType="decimal-pad"
                value={draft.foodCharge}
                onChangeText={(text) => update({ foodCharge: moneyText(text) })}
                error={errors.foodCharge}
                isOptional
              />
            ) : null}
          </SheetRow>
        ) : null}
        <MoneyRow title="Move-in charge, one-time" value={draft.moveInCharge} onChange={(moveInCharge) => update({ moveInCharge })} error={errors.moveInCharge} />
        {ask.electricityCharge ? (
          <MoneyRow title="Electricity, a month" value={draft.electricityCharge} onChange={(electricityCharge) => update({ electricityCharge })} error={errors.electricityCharge} />
        ) : null}
        <BrokerageRow {...fields} />
      </RowGroup>
    </>
  );
}
