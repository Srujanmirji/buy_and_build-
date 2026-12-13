import { FOOD_CHARGE_OPTIONS, PG_RENT_INCLUDES_OPTIONS, livingAsks } from '@buybuild/utils/listing-form/post-living';
import type { StepProps } from './BasicsStep';
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';
import { moneyText } from './post-inputs';

/**
 * A PG's price step: its rent is per bed, set on the details step, so this
 * asks only what comes on top of it, or with it.
 */
export function PgCharges({ draft, errors, update }: StepProps) {
  const ask = livingAsks(draft);

  return (
    <>
      <h2 className="property-post-subhead">Charges</h2>
      {ask.food ? (
        <ChoiceGroup
          name="food-charges"
          legend="Food charges"
          options={FOOD_CHARGE_OPTIONS}
          value={draft.foodCharges}
          onChange={(foodCharges) => update({ foodCharges })}
          optional
        />
      ) : null}
      {ask.foodAmount ? (
        <TextField
          id="post-food-charge"
          label="Food, a month"
          prefix="₹"
          inputMode="numeric"
          value={draft.foodCharge}
          onChange={(text) => update({ foodCharge: moneyText(text) })}
          error={errors.foodCharge}
          optional
        />
      ) : null}
      <CheckGroup
        name="pg-rent-includes"
        legend="Rent includes"
        options={PG_RENT_INCLUDES_OPTIONS}
        values={draft.pgRentIncludes}
        onChange={(pgRentIncludes) => update({ pgRentIncludes })}
      />
      <div className="property-post-row">
        <TextField
          id="post-move-in-charge"
          label="Move-in charge, one-time"
          prefix="₹"
          inputMode="numeric"
          value={draft.moveInCharge}
          onChange={(text) => update({ moveInCharge: moneyText(text) })}
          error={errors.moveInCharge}
          optional
        />
        {ask.electricityCharge ? (
          <TextField
            id="post-electricity-charge"
            label="Electricity, a month"
            prefix="₹"
            inputMode="numeric"
            value={draft.electricityCharge}
            onChange={(text) => update({ electricityCharge: moneyText(text) })}
            error={errors.electricityCharge}
            optional
          />
        ) : null}
      </div>
    </>
  );
}
