import {
  OTHER_ROOM_OPTIONS,
  OVERLOOKING_OPTIONS,
  POWER_BACKUP_OPTIONS,
  amenityGroups,
  amenityQuestions,
  groupPatch,
  groupTicks,
  powerBackupValue,
  propertyKind,
  ruleChoices,
  waterOptions,
  withPowerBackup,
  type AmenityGroup,
} from '@buybuild/utils/listing-form/amenities';
import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { CONFIRMATION, FACING_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { CheckBox, CheckGroup, ChoiceGroup, Field, FieldError, type FieldsProps } from '../fields';
import { Block } from '../parts';
import { inOrder, named } from '../rowValues';
import { hasRules } from '../stepPlan';
import { RulesPage } from './amenities/RulesPage';
import { IconTiles } from './pricing/IconTiles';

const GATED = ruleChoices('Yes', 'No');

/** The design's order, drawn for a house; a flat has a longer list of its own and keeps it. */
const HOUSE_AMENITIES = ['car_parking', 'garden', 'borewell', 'cctv', 'solar', 'terrace'];
const HOUSE_ICONS = {
  garden: 'garden',
  car_parking: 'car',
  cctv: 'cctv',
  terrace: 'terrace',
  solar: 'solar',
  borewell: 'borewell',
} as const;
const HOUSE_NAMES = { car_parking: 'Parking', cctv: 'Cameras', solar: 'Solar', terrace: 'Terrace' };
const NAMES = {
  vaastu_compliant: 'Vastu friendly',
  recently_renovated: 'Newly renovated',
  servant_entry: 'Staff entry',
  near_metro: 'Metro',
  near_school: 'School',
  near_hospital: 'Hospital',
  near_market: 'Market',
  near_railway_station: 'Railway station',
  near_bus_stop: 'Bus stop',
  near_highway: 'Highway',
  near_mall: 'Mall',
};
const OTHER_ROOMS = named(OTHER_ROOM_OPTIONS, { servant: 'Staff room' });
const BACKUP = named(POWER_BACKUP_OPTIONS, { partial: 'Some' });

interface AmenitiesProps extends FieldsProps {
  /** The second page, for a rental or a PG. */
  isRules: boolean;
  onAmenities: () => void;
}

/**
 * What comes with it, the owner's rules, and the owner saying it is theirs:
 * the website's amenities step (PostAmenities, PostRules, PostPgRules). Every
 * question depends on what the property is, from the shared rules: an office is
 * not asked about a play area, and land is asked about its road and boundary,
 * not its lift.
 */
export function AmenitiesStep({ isRules, onAmenities, ...fields }: AmenitiesProps) {
  return (
    <>
      {isRules ? <RulesPage {...fields} onAmenities={onAmenities} /> : <Amenities {...fields} />}
      {isRules || !hasRules(fields.draft) ? <Confirm {...fields} /> : null}
    </>
  );
}

function Amenities(fields: FieldsProps) {
  const { draft, update } = fields;
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const groups = amenityGroups(draft.propertyType);
  const ticksOf = (group: AmenityGroup) => ({
    values: groupTicks(group, draft.amenities),
    onChange: (next: string[]) => update({ amenities: groupPatch(group, draft.amenities, next) }),
  });
  const main = groups.find((group) => group.name === 'amenities');
  const features = groups.find((group) => group.name === 'features');
  const nearby = groups.find((group) => group.name === 'nearby');

  return (
    <>
      {main && propertyKind(draft.propertyType) === 'house' ? (
        <IconTiles
          legend={main.legend}
          options={named(inOrder(main.options, HOUSE_AMENITIES), HOUSE_NAMES)}
          icons={HOUSE_ICONS}
          values={ticksOf(main).values}
          // Kept in the group's own order, not the drawn one.
          onChange={(next) =>
            ticksOf(main).onChange(
              main.options.map((option) => option.value).filter((value) => next.includes(value)),
            )
          }
          columns={3}
          height={78}
        />
      ) : null}
      {main && propertyKind(draft.propertyType) !== 'house' ? (
        <Block>
          {/* The step's own title asks about these. */}
          <CheckGroup
            legend={main.legend}
            isLegendHidden
            options={main.options}
            {...ticksOf(main)}
          />
        </Block>
      ) : null}
      {features || ask.otherRooms ? (
        <Block title="About the home">
          {features ? (
            <CheckGroup
              legend="It is also"
              options={named(features.options, NAMES)}
              {...ticksOf(features)}
            />
          ) : null}
          {ask.otherRooms ? (
            <CheckGroup
              legend="Extra rooms"
              options={OTHER_ROOMS}
              values={draft.otherRooms}
              onChange={(otherRooms) => update({ otherRooms })}
            />
          ) : null}
        </Block>
      ) : null}
      {nearby ? (
        <Block title="What is close by">
          <CheckGroup
            legend="What is close by"
            isLegendHidden
            options={named(nearby.options, NAMES)}
            {...ticksOf(nearby)}
          />
        </Block>
      ) : null}
      <Supplies {...fields} />
      <Building {...fields} />
    </>
  );
}

function Supplies({ draft, update }: FieldsProps) {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  if (!ask.powerBackup && !ask.water && !ask.gated) return null;
  const title = [ask.powerBackup && 'power', ask.water && 'water', ask.gated && 'safety'].filter(
    (word) => word !== false,
  );
  const joined =
    title.length === 1 ? (title[0] ?? '') : `${title.slice(0, -1).join(', ')} and ${title.at(-1)}`;
  return (
    <Block title={joined.charAt(0).toUpperCase() + joined.slice(1)}>
      {ask.powerBackup ? (
        <ChoiceGroup
          legend="Power backup"
          isSegmented
          options={BACKUP}
          value={powerBackupValue(draft.amenities, draft.noPowerBackup)}
          onChange={(level) =>
            update({
              amenities: withPowerBackup(draft.amenities, level),
              noPowerBackup: level === 'none',
            })
          }
        />
      ) : null}
      {ask.water ? (
        <ChoiceGroup
          legend="Water"
          options={waterOptions(draft.propertyType)}
          value={draft.waterSupply}
          onChange={(waterSupply) => update({ waterSupply })}
        />
      ) : null}
      {ask.gated ? (
        <ChoiceGroup
          legend="Gated, with a guard"
          isSegmented
          options={GATED}
          value={draft.gatedSecurity}
          onChange={(gatedSecurity) => update({ gatedSecurity })}
        />
      ) : null}
    </Block>
  );
}

function Building({ draft, update }: FieldsProps) {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  if (!ask.facing && !ask.age && !ask.overlooking) return null;
  const isPlot = draft.category === 'plot';
  return (
    <Block title={isPlot ? 'The place' : 'The building'} isOptional>
      {ask.facing ? (
        <ChoiceGroup
          legend={isPlot ? 'It faces' : 'Front door faces'}
          options={FACING_OPTIONS}
          value={draft.facing}
          onChange={(facing) => update({ facing })}
        />
      ) : null}
      {ask.age ? (
        <Field
          label="Age of the building"
          keyboardType="number-pad"
          value={draft.ageYears}
          onChangeText={(text) => update({ ageYears: digits(text, 3) })}
          hint="Type 0 if it is new"
          suffix="years"
        />
      ) : null}
      {ask.overlooking ? (
        <CheckGroup
          legend="Looks out on"
          options={named(OVERLOOKING_OPTIONS, { other: 'Other' })}
          values={draft.overlooking}
          onChange={(overlooking) => update({ overlooking })}
        />
      ) : null}
    </Block>
  );
}

/** The owner's word that it is theirs, which closes the step. */
function Confirm({ draft, errors, update }: FieldsProps) {
  return (
    <Block>
      <CheckBox
        isPlain
        label={CONFIRMATION[draft.role || 'owner'].label}
        detail="We may ask for proof before it goes live"
        checked={draft.isOwner}
        onChange={(isOwner) => update({ isOwner })}
      />
      <FieldError message={errors.isOwner} />
    </Block>
  );
}
