import { formatINR, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { FOOD_CHARGE_OPTIONS, PG_RENT_INCLUDES_OPTIONS, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { TextLink } from '@/features/ui/TextLink';
import { ChoiceGroup, FieldError, MoneyField, Note, type FieldsProps } from '../../fields';
import { Block, SumCard, SumLines } from '../../parts';
import { named } from '../../rowValues';
import { IconTiles } from './IconTiles';
import { BrokerageCard } from './terms';
import { pgMonth, sharingName } from './totals';

const ICONS = {
  laundry: 'washingMachine',
  electricity: 'bolt',
  water: 'water',
  wifi: 'wifi',
  housekeeping: 'broom',
  dth: 'cableTv',
} as const;
const COVERS = named(PG_RENT_INCLUDES_OPTIONS, { housekeeping: 'Cleaning', dth: 'Cable TV' });
const FOOD = named(FOOD_CHARGE_OPTIONS, { included: 'In the rent', fixed_monthly: 'Fixed a month' });

/**
 * A PG's price step (the website's PgCharges): its rent is per bed, set on the
 * details step, so this asks only what comes on top of it, or with it.
 */
export function PgCharges({ onRooms, ...fields }: FieldsProps & { onRooms: () => void }) {
  const { draft, errors, update } = fields;
  const ask = livingAsks(draft);
  const month = pgMonth(draft);
  const rents = draft.pgRooms.flatMap((room) => {
    const rent = parseRupeesToPaise(room.rent);
    return rent === null ? [] : [{ label: sharingName(room.sharing), value: formatINR(rent) }];
  });

  return (
    <>
      <IconTiles
        legend="Rent includes"
        columns={3}
        height={78}
        options={COVERS}
        icons={ICONS}
        values={draft.pgRentIncludes}
        onChange={(pgRentIncludes) => update({ pgRentIncludes })}
      />
      <Block title="Bed rent">
        {rents.length > 0 ? <SumLines lines={rents} /> : null}
        <Note>Set with your rooms in step 3.</Note>
        <TextLink label="Change rents" onPress={onRooms} />
      </Block>
      {ask.food ? (
        <Block title="Food" isOptional>
          <ChoiceGroup legend="How do you charge for food?" options={FOOD} value={draft.foodCharges} onChange={(foodCharges) => update({ foodCharges })} />
          {ask.foodAmount ? (
            <MoneyField label="Food, a month" value={draft.foodCharge} onChangeText={(foodCharge) => update({ foodCharge })} error={errors.foodCharge} />
          ) : (
            <FieldError message={errors.foodCharge} />
          )}
        </Block>
      ) : null}
      <Block title="On top of the rent" isOptional>
        {ask.electricityCharge ? (
          <MoneyField
            label="Electricity, a month"
            value={draft.electricityCharge}
            onChangeText={(electricityCharge) => update({ electricityCharge })}
            error={errors.electricityCharge}
            hint="Asked because the rent does not cover it"
          />
        ) : null}
        <MoneyField label="Joining charge, one time" value={draft.moveInCharge} onChangeText={(moveInCharge) => update({ moveInCharge })} error={errors.moveInCharge} />
      </Block>
      {month ? <SumCard title={month.title} lines={month.lines} total={month.total} note={month.note || undefined} /> : null}
      <BrokerageCard {...fields} />
    </>
  );
}
