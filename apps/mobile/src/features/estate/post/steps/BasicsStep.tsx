import { Alert, StyleSheet, View } from 'react-native';
import { categoryPatch, hasLaterAnswers, purposePatch, rolePatch, typePatch } from '@buybuild/utils/listing-form/post-basics';
import {
  CATEGORIES,
  LOCATED_IN_OPTIONS,
  MANDATE_OPTIONS,
  OCCUPANCY_OPTIONS,
  ROLE_OPTIONS,
  SUBTYPE_OPTIONS,
  TRANSACTION_OPTIONS,
  asksOccupancy,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { FactRows } from '@/features/ui/FactRows';
import { ChoiceGroup, Note, Space, Subhead, type FieldsProps } from '../fields';
import { inOrder, labelOf } from '../rowValues';

const PURPOSE_OPTIONS = [
  { value: 'rent', label: 'Rent it out' },
  { value: 'sale', label: 'Sell it' },
] as const;

const KIND_LEGEND: Record<string, string> = {
  residential: 'What kind of home',
  commercial: 'What kind of space',
  plot: 'What kind of land',
};

/** The design's order for the kinds of home. */
const HOME_ORDER = [
  'apartment',
  'villa',
  'duplex',
  'independent_house',
  'penthouse',
  'serviced_apartment',
  'builder_floor',
  'farmhouse',
];

/** Who is posting and rent or sale, read-only: they cannot change once a listing is posted. */
function LockedBasics({ draft }: Pick<FieldsProps, 'draft'>) {
  const role = labelOf(ROLE_OPTIONS, draft.role) || draft.role;
  const mandate = labelOf(MANDATE_OPTIONS, draft.agentMandate);
  const who = mandate ? `${role}, ${mandate}` : role;
  const want = labelOf(PURPOSE_OPTIONS, draft.purpose);
  return (
    <View
      accessible
      accessibilityLabel={`Fixed once posted. I am the: ${who}. I want to: ${want}. These stay as they were when you posted. To change them, post a new listing.`}
      style={styles.locked}
    >
      <Subhead>Fixed once posted</Subhead>
      <FactRows
        facts={[
          { label: 'I want to', value: want },
          { label: 'I am the', value: who },
        ]}
      />
      <Note>These stay as they were when you posted. To change them, post a new listing.</Note>
    </View>
  );
}

/** Who is posting, rent or sale, and what kind of property it is (mobile posting M1). `isLocked` is a posted listing being edited. */
export function BasicsFields({ draft, errors, update, isLocked = false }: FieldsProps & { isLocked?: boolean }) {
  const category = CATEGORIES.find((option) => option.id === draft.category) ?? CATEGORIES[0];
  // A sale cannot become a PG: picking one would turn it into a rental.
  const categories = CATEGORIES.filter((option) => !(isLocked && draft.purpose === 'sale' && option.id === 'pg'));
  const subtype = SUBTYPE_OPTIONS[draft.propertyType];
  // A change that reshapes the later steps waits until the poster confirms it, as on the website.
  const change = (patch: Partial<OwnerListingDraft>) => {
    if (!hasLaterAnswers(draft)) return update(patch);
    Alert.alert('Change this answer?', 'Some of the details you have already filled in may need answering again.', [
      { text: 'Keep it as it was', style: 'cancel' },
      { text: 'Change it', onPress: () => update(patch) },
    ]);
  };
  return (
    <>
      <Space size={24} />
      <ChoiceGroup
        legend="Property type"
        isLegendHidden
        options={categories.map((option) => ({ value: option.id, label: option.label }))}
        value={draft.category}
        onChange={(next) => change(categoryPatch(draft, next))}
      />
      {draft.category === 'pg' || !category ? null : (
        <>
          <Space size={40} />
          <ChoiceGroup
            legend={KIND_LEGEND[category.id] ?? 'What kind'}
            options={inOrder(category.types, HOME_ORDER)}
            value={draft.propertyType}
            onChange={(propertyType) => update(typePatch(propertyType))}
            error={errors.propertyType}
          />
        </>
      )}
      {subtype ? (
        <>
          <Space size={40} />
          <ChoiceGroup
            legend={subtype.legend}
            options={subtype.options}
            value={draft.propertySubtype}
            onChange={(propertySubtype) => update({ propertySubtype })}
            error={errors.propertySubtype}
            isOptional={draft.category !== 'commercial'}
          />
        </>
      ) : null}
      {draft.propertyType === 'commercial_shop' ? (
        <>
          <Space size={40} />
          <ChoiceGroup legend="Your shop is located inside" options={LOCATED_IN_OPTIONS} value={draft.locatedIn} onChange={(locatedIn) => update({ locatedIn })} isOptional />
        </>
      ) : null}

      <Space size={52} />
      {isLocked ? (
        <LockedBasics draft={draft} />
      ) : (
        <>
          <ChoiceGroup legend="I want to" isSegmented options={PURPOSE_OPTIONS} value={draft.purpose} onChange={(purpose) => change(purposePatch(draft, purpose))} />
          <Space size={32} />
          <ChoiceGroup legend="I am the" isSegmented options={ROLE_OPTIONS} value={draft.role} onChange={(role) => update(rolePatch(role))} error={errors.role} />
          {draft.role === 'agent' ? (
            <>
              <Space size={32} />
              <ChoiceGroup
                legend="How you are listing it"
                options={MANDATE_OPTIONS}
                value={draft.agentMandate}
                onChange={(agentMandate) => update({ agentMandate })}
                error={errors.agentMandate}
              />
            </>
          ) : null}
          {draft.role === 'agent' || draft.role === 'builder' ? (
            <>
              <Space size={16} />
              <Note>Listings from agents and builders go live once our team approves them, usually within a working day.</Note>
            </>
          ) : null}
        </>
      )}
      {draft.purpose === 'sale' ? (
        <>
          <Space size={32} />
          <ChoiceGroup
            legend="New or resale?"
            isSegmented
            options={TRANSACTION_OPTIONS}
            value={draft.transactionType}
            onChange={(transactionType) => update({ transactionType })}
            isOptional
          />
        </>
      ) : null}
      {asksOccupancy(draft) ? (
        <>
          <Space size={32} />
          <ChoiceGroup legend="You are renting out" options={OCCUPANCY_OPTIONS} value={draft.occupancy} onChange={(occupancy) => update({ occupancy })} isOptional />
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  locked: { gap: 8 },
});
