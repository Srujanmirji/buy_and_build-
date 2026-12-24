import { StyleSheet, View } from 'react-native';
import { isAgentOrBuilder, moneyText } from '@buybuild/utils/listing-form/post-inputs';
import { FOOD_CHARGE_OPTIONS, PG_RENT_INCLUDES_OPTIONS, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { NumberField } from '@/features/ui/NumberField';
import { ChoiceGroup, Field, FieldError, type FieldsProps } from '../../fields';
import { Block, PalePanel, RowCard } from '../../parts';
import { plainNumber } from '../../rowValues';
import { BrokerageRow } from './BrokerageRow';
import { IconTiles } from './IconTiles';

const ICONS = {
  laundry: 'washingMachine',
  electricity: 'bolt',
  water: 'water',
  wifi: 'wifi',
  housekeeping: 'broom',
  dth: 'cableTv',
} as const;

/** How far the tiles reach up into the header; the wizard leaves it that much tint. */
const LIFT = 64;

/**
 * A PG's price step (the website's PgCharges): its rent is per bed, set on the
 * details step, so this asks only what comes on top of it, or with it.
 */
export function PgCharges(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  const ask = livingAsks(draft);

  return (
    <>
      <View style={styles.tiles}>
        <IconTiles
          legend="Rent includes"
          columns={3}
          isDense
          options={PG_RENT_INCLUDES_OPTIONS}
          icons={ICONS}
          values={draft.pgRentIncludes}
          onChange={(pgRentIncludes) => update({ pgRentIncludes })}
        />
      </View>
      <View style={styles.sections}>
        {ask.food ? (
          <Block title="Food charges" isOptional>
            <PalePanel>
              <ChoiceGroup
                legend="Food charges"
                isLegendHidden
                isSegmented
                options={FOOD_CHARGE_OPTIONS}
                value={draft.foodCharges}
                onChange={(foodCharges) => update({ foodCharges })}
              />
              {ask.foodAmount ? (
                <View style={styles.field}>
                  <NumberField
                    label="Food, a month (optional)"
                    hasDecimals
                    value={plainNumber(draft.foodCharge)}
                    onChangeText={(text) => update({ foodCharge: moneyText(text) })}
                    hasError={Boolean(errors.foodCharge)}
                  />
                  <FieldError message={errors.foodCharge} />
                </View>
              ) : (
                <FieldError message={errors.foodCharge} />
              )}
            </PalePanel>
          </Block>
        ) : null}
        <Block title="On top of the rent" isOptional>
          <View style={styles.fields}>
            <Field
              label="Move-in charge, one-time"
              prefix="₹"
              keyboardType="decimal-pad"
              value={draft.moveInCharge}
              onChangeText={(text) => update({ moveInCharge: moneyText(text) })}
              error={errors.moveInCharge}
            />
            {ask.electricityCharge ? (
              <Field
                label="Electricity, a month"
                prefix="₹"
                keyboardType="decimal-pad"
                value={draft.electricityCharge}
                onChangeText={(text) => update({ electricityCharge: moneyText(text) })}
                error={errors.electricityCharge}
              />
            ) : null}
          </View>
        </Block>
        {isAgentOrBuilder(draft) ? (
          <RowCard>
            <BrokerageRow {...fields} />
          </RowCard>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  tiles: { marginTop: -LIFT },
  sections: { marginTop: 32, gap: 28 },
  field: { gap: 8 },
  fields: { gap: 20 },
});
