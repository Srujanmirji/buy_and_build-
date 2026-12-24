import { StyleSheet, View } from 'react-native';
import { POSSESSION_OPTIONS } from '@buybuild/utils/listing-form/post-inputs';
import { livingAsks } from '@buybuild/utils/listing-form/post-living';
import { ChoiceGroup, Field, Space, type FieldsProps } from '../fields';
import { bedroomsShown } from '../rowValues';
import { AreaField } from './details/AreaField';
import { CountRow } from './details/CountRow';
import { FlatmateRoom } from './details/FlatmateRoom';
import { FurnishingField } from './details/FurnishingField';
import { MoreDetails } from './details/MoreDetails';
import { PgProfile } from './details/PgProfile';

/** The shared options stop at 9, which means nine or more. */
const MOST_BEDROOMS = 9;
const MOST_ROOMS = 99;

/**
 * The property profile (mobile posting M2 and M3): the website's DetailsStep
 * for every kind, question for question. What buyers compare first is on the
 * page; the rest opens from its rows. A PG and a flatmate's room have their own parts.
 */
export function DetailsStep({ draft, errors, update }: FieldsProps) {
  const isHome = draft.category === 'residential';
  const isPlot = draft.category === 'plot';
  const fields = { draft, errors, update };

  if (draft.propertyType === 'pg') return <PgProfile {...fields} />;

  return (
    <>
      <Space size={32} />
      <AreaField label={isPlot ? 'Plot area' : 'Built-up area'} {...fields} />
      {isHome ? (
        <>
          <Space size={32} />
          <View style={styles.counts}>
            <CountRow
              label="Bedrooms"
              value={draft.bedrooms}
              shown={bedroomsShown(draft.bedrooms)}
              onChange={(bedrooms) => update({ bedrooms })}
              max={MOST_BEDROOMS}
              error={errors.bedrooms}
              isRequired
            />
            <CountRow label="Bathrooms" value={draft.bathrooms} onChange={(bathrooms) => update({ bathrooms })} max={MOST_ROOMS} />
            <CountRow label="Balconies" value={draft.balconies} onChange={(balconies) => update({ balconies })} max={MOST_ROOMS} />
          </View>
        </>
      ) : null}
      {livingAsks(draft).flatmates ? (
        <>
          <Space size={44} />
          <FlatmateRoom draft={draft} update={update} />
        </>
      ) : null}
      {isPlot ? null : (
        <>
          <Space size={44} />
          <FurnishingField {...fields} />
        </>
      )}
      {draft.purpose === 'sale' ? (
        <>
          <Space size={32} />
          <ChoiceGroup legend="Possession" isSegmented options={POSSESSION_OPTIONS} value={draft.possession} onChange={(possession) => update({ possession })} isOptional />
          {draft.possession === 'under_construction' ? (
            <>
              <Space size={24} />
              <Field
                label="RERA registration number"
                value={draft.reraNumber}
                onChangeText={(reraNumber) => update({ reraNumber })}
                placeholder="PRM/KA/RERA/1251/446/PR/171014/000287"
                hint="On the project's RERA certificate. Buyers can check it on the state RERA site."
                error={errors.reraNumber}
                autoCapitalize="characters"
                autoCorrect={false}
              />
            </>
          ) : null}
        </>
      ) : null}
      <Space size={48} />
      <MoreDetails {...fields} />
    </>
  );
}

const styles = StyleSheet.create({
  counts: { gap: 8 },
});
