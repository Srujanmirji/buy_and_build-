import { Alert, StyleSheet, Text, View } from 'react-native';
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
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { ChoiceGroup, Note, type FieldsProps } from '../fields';

const PURPOSE_OPTIONS = [
  { value: 'rent', label: 'Rent it out' },
  { value: 'sale', label: 'Sell it' },
] as const;

/** Who is posting and rent or sale, read-only: they cannot change once a listing is posted. */
function LockedBasics({ draft }: Pick<FieldsProps, 'draft'>) {
  const c = useColors();
  const role = ROLE_OPTIONS.find((option) => option.value === draft.role)?.label ?? draft.role;
  const mandate = MANDATE_OPTIONS.find((option) => option.value === draft.agentMandate)?.label;
  const who = mandate ? `${role}, ${mandate}` : role;
  const want = draft.purpose === 'sale' ? 'Sell it' : 'Rent it out';
  return (
    <View
      accessible
      accessibilityLabel={`Fixed once posted. I am: ${who}. You want to: ${want}. These stay as they were when you posted. To change them, post a new listing.`}
      style={[styles.locked, { borderColor: c.border, backgroundColor: c.surface }]}
    >
      <Text style={[textStyles.headline, { color: c.ink }]}>Fixed once posted</Text>
      <Text style={[textStyles.subheadline, { color: c.ink }]}>I am: {who}</Text>
      <Text style={[textStyles.subheadline, { color: c.ink }]}>You want to: {want}</Text>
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
      {isLocked ? <LockedBasics draft={draft} /> : null}
      {isLocked ? null : (
        <ChoiceGroup legend="I am" options={ROLE_OPTIONS} value={draft.role} onChange={(role) => update(rolePatch(role))} error={errors.role} />
      )}
      {!isLocked && draft.role === 'agent' ? (
        <ChoiceGroup
          legend="How you are listing it"
          options={MANDATE_OPTIONS}
          value={draft.agentMandate}
          onChange={(agentMandate) => update({ agentMandate })}
          error={errors.agentMandate}
        />
      ) : null}
      {!isLocked && (draft.role === 'agent' || draft.role === 'builder') ? (
        <Note>Listings from agents and builders go live once our team approves them, usually within a working day.</Note>
      ) : null}
      {isLocked ? null : (
        <ChoiceGroup legend="You want to" options={PURPOSE_OPTIONS} value={draft.purpose} onChange={(purpose) => change(purposePatch(draft, purpose))} />
      )}
      <ChoiceGroup
        legend="Property type"
        options={categories.map((option) => ({ value: option.id, label: option.label }))}
        value={draft.category}
        onChange={(next) => change(categoryPatch(draft, next))}
      />
      {draft.category === 'pg' || !category ? null : (
        <ChoiceGroup
          legend={`What kind of ${category.label.toLowerCase()} property`}
          options={category.types}
          value={draft.propertyType}
          onChange={(propertyType) => update(typePatch(propertyType))}
          error={errors.propertyType}
        />
      )}
      {subtype ? (
        <ChoiceGroup
          legend={subtype.legend}
          options={subtype.options}
          value={draft.propertySubtype}
          onChange={(propertySubtype) => update({ propertySubtype })}
          error={errors.propertySubtype}
          isOptional={draft.category !== 'commercial'}
        />
      ) : null}
      {draft.propertyType === 'commercial_shop' ? (
        <ChoiceGroup legend="Your shop is located inside" options={LOCATED_IN_OPTIONS} value={draft.locatedIn} onChange={(locatedIn) => update({ locatedIn })} isOptional />
      ) : null}
      {draft.purpose === 'sale' ? (
        <ChoiceGroup
          legend="New or resale?"
          options={TRANSACTION_OPTIONS}
          value={draft.transactionType}
          onChange={(transactionType) => update({ transactionType })}
          isOptional
        />
      ) : null}
      {asksOccupancy(draft) ? (
        <ChoiceGroup legend="You are renting out" options={OCCUPANCY_OPTIONS} value={draft.occupancy} onChange={(occupancy) => update({ occupancy })} isOptional />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  locked: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card, borderCurve: 'continuous', padding: 12, gap: 4 },
});
