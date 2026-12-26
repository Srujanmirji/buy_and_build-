import { View } from 'react-native';
import { bighaDefault } from '@buybuild/utils/listing-form/land-units';
import { areaUnitPatch, decimal } from '@buybuild/utils/listing-form/post-inputs';
import { AREA_UNITS } from '@buybuild/utils/listing-form/post-property';
import { ChoiceGroup, NumberInput, fieldStyles, type FieldsProps } from '../../fields';
import { labelOf } from '../../rowValues';

const UNITS = AREA_UNITS.map((unit) => ({ ...unit, label: `${unit.label.charAt(0).toUpperCase()}${unit.label.slice(1)}` }));

/** The unit every area on the listing is in, said in each area's field. */
export const unitOf = (draft: FieldsProps['draft']): string => labelOf(AREA_UNITS, draft.areaUnit) || 'sq ft';

/** The main area: built-up, or the plot's. */
export function AreaField({ label, hint, draft, errors, update }: FieldsProps & { label: string; hint?: string }) {
  return <NumberInput label={label} value={draft.area} onChangeText={(text) => update({ area: decimal(text) })} suffix={unitOf(draft)} hint={hint} error={errors.area} />;
}

/** Which unit the areas are in; a bigha also says how big it is here. */
export function UnitField({ legend, count, draft, errors, update }: FieldsProps & { legend: string; count: number }) {
  const usualBigha = bighaDefault(draft.state);
  return (
    <>
      <ChoiceGroup legend={legend} options={UNITS} value={draft.areaUnit} onChange={(areaUnit) => update(areaUnitPatch(draft, areaUnit))} more={{ count, label: 'More units' }} />
      {draft.areaUnit === 'bigha' ? (
        <NumberInput
          label="1 bigha here is"
          suffix="sq ft"
          value={draft.bighaSqft}
          onChangeText={(text) => update({ bighaSqft: decimal(text) })}
          hint={
            usualBigha === undefined
              ? 'A bigha differs from place to place. Check the land record for its size here.'
              : `Usual in ${draft.state}. It varies by district, so check the land record.`
          }
          error={errors.bighaSqft}
        />
      ) : null}
    </>
  );
}

/** The other two areas a building has, side by side. */
export function MoreAreas({ draft, errors, update }: FieldsProps) {
  return (
    <View style={fieldStyles.row}>
      <View style={fieldStyles.half}>
        <NumberInput label="Carpet area" value={draft.carpetArea} onChangeText={(text) => update({ carpetArea: decimal(text) })} suffix={unitOf(draft)} hint="The floor inside the walls" error={errors.carpetArea} />
      </View>
      <View style={fieldStyles.half}>
        <NumberInput
          label="Super built-up"
          value={draft.superBuiltUpArea}
          onChangeText={(text) => update({ superBuiltUpArea: decimal(text) })}
          suffix={unitOf(draft)}
          hint="With a share of lobbies and stairs"
          error={errors.superBuiltUpArea}
        />
      </View>
    </View>
  );
}
