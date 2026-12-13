import { View } from 'react-native';
import { FOOD_CHARGE_OPTIONS, PG_RENT_INCLUDES_OPTIONS, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { moneyText } from '@buybuild/utils/listing-form/post-inputs';
import { CheckGroup, ChoiceGroup, Field, Subhead, fieldStyles, type FieldsProps } from '../../fields';

/**
 * A PG's price step (the website's PgCharges): its rent is per bed, set on the
 * details step, so this asks only what comes on top of it, or with it.
 */
export function PgCharges({ draft, errors, update }: FieldsProps) {
  const ask = livingAsks(draft);

  return (
    <>
      <Subhead>Charges</Subhead>
      {ask.food ? (
        <ChoiceGroup legend="Food charges" options={FOOD_CHARGE_OPTIONS} value={draft.foodCharges} onChange={(foodCharges) => update({ foodCharges })} isOptional />
      ) : null}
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
      <CheckGroup legend="Rent includes" options={PG_RENT_INCLUDES_OPTIONS} values={draft.pgRentIncludes} onChange={(pgRentIncludes) => update({ pgRentIncludes })} />
      <View style={fieldStyles.row}>
        <View style={fieldStyles.half}>
          <Field
            label="Move-in charge, one-time"
            prefix="₹"
            keyboardType="decimal-pad"
            value={draft.moveInCharge}
            onChangeText={(text) => update({ moveInCharge: moneyText(text) })}
            error={errors.moveInCharge}
            isOptional
          />
        </View>
        {ask.electricityCharge ? (
          <View style={fieldStyles.half}>
            <Field
              label="Electricity, a month"
              prefix="₹"
              keyboardType="decimal-pad"
              value={draft.electricityCharge}
              onChangeText={(text) => update({ electricityCharge: moneyText(text) })}
              error={errors.electricityCharge}
              isOptional
            />
          </View>
        ) : null}
      </View>
    </>
  );
}
