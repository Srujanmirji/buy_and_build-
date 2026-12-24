import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { categoryPatch, hasLaterAnswers, purposePatch, rolePatch, typePatch } from '@buybuild/utils/listing-form/post-basics';
import {
  CATEGORIES,
  LOCATED_IN_OPTIONS,
  OCCUPANCY_OPTIONS,
  ROLE_OPTIONS,
  SUBTYPE_OPTIONS,
  TRANSACTION_OPTIONS,
  asksOccupancy,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { ConfirmSheet } from '@/features/ui/ConfirmSheet';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Explainer, LockedCard, WhoCard } from '../BasicsCards';
import { CategoryTiles } from '../CategoryTiles';
import type { PostAgainNotice } from '../editFlow';
import { ChoiceGroup, type FieldsProps } from '../fields';
import { Block } from '../parts';
import { PostAgainBanner } from '../PostAgainBanner';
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

/** The order of the kinds of home where the tiles open the page. */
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

interface BasicsProps extends FieldsProps {
  /** A posted listing being edited. */
  isLocked?: boolean;
  postAgain?: PostAgainNotice | null;
  /** What an edit does, said under the fixed answers. */
  explainer?: string;
}

/** An agent or builder is asked who they are first, as is anyone whose answer is fixed. */
export const isWhoFirst = (role: OwnerListingDraft['role']) => role === 'agent' || role === 'builder';

/** How far the step's first card or tiles reach up into the header. */
export function basicsLift(draft: OwnerListingDraft, isLocked: boolean, isPostAgain: boolean): number {
  return !isPostAgain && (isLocked || isWhoFirst(draft.role)) ? 96 : 88;
}

/** Who is posting, rent or sale, and what kind of property it is (mobile posting M1). */
export function BasicsFields({ draft, errors, update, isLocked = false, postAgain = null, explainer = '' }: BasicsProps) {
  // A change that reshapes the later steps waits until the poster confirms it, as on the website.
  const [waiting, setWaiting] = useState<Partial<OwnerListingDraft> | null>(null);
  const change = (patch: Partial<OwnerListingDraft>) => (hasLaterAnswers(draft) ? setWaiting(patch) : update(patch));
  const fields = { draft, errors, update };
  const isWho = !isLocked && isWhoFirst(draft.role);
  const want = labelOf(PURPOSE_OPTIONS, draft.purpose);
  const lift = basicsLift(draft, isLocked, postAgain !== null);
  const isTilesFirst = !isLocked && !isWho && postAgain === null;
  const purpose = (legend: string) => (
    <ChoiceGroup legend={legend} isSegmented options={PURPOSE_OPTIONS} value={draft.purpose} onChange={(next) => change(purposePatch(draft, next))} />
  );
  const card = isLocked ? <LockedCard draft={draft} want={want} /> : isWho ? <WhoCard {...fields} /> : null;

  return (
    <>
      {postAgain ? (
        <OverlapCard lift={lift}>
          <PostAgainBanner notice={postAgain} />
        </OverlapCard>
      ) : null}
      {card ? (
        <View style={postAgain ? styles.afterBanner : undefined}>
          <OverlapCard lift={postAgain ? 0 : lift}>{card}</OverlapCard>
        </View>
      ) : null}
      {isLocked && explainer ? <Explainer text={explainer} /> : null}
      <View style={[styles.sections, isTilesFirst ? { marginTop: -lift } : styles.afterCard]}>
        {isWho ? purpose('You want to') : null}
        <Kind {...fields} change={change} isLocked={isLocked} isFirst={isTilesFirst} />
        {isLocked || isWho ? null : (
          <>
            {purpose('I want to')}
            <ChoiceGroup legend="I am the" isSegmented options={ROLE_OPTIONS} value={draft.role} onChange={(role) => update(rolePatch(role))} error={errors.role} />
          </>
        )}
        {draft.purpose === 'sale' ? (
          <ChoiceGroup
            legend="New or resale?"
            isSegmented
            options={TRANSACTION_OPTIONS}
            value={draft.transactionType}
            onChange={(transactionType) => update({ transactionType })}
            isOptional
          />
        ) : null}
        {asksOccupancy(draft) ? (
          <ChoiceGroup legend="You are renting out" options={OCCUPANCY_OPTIONS} value={draft.occupancy} onChange={(occupancy) => update({ occupancy })} isOptional />
        ) : null}
      </View>
      <ConfirmSheet
        isVisible={waiting !== null}
        title="Change this answer?"
        message="Some of the details you have already filled in may need answering again."
        confirmLabel="Change it"
        cancelLabel="Keep it as it was"
        onConfirm={() => {
          if (waiting) update(waiting);
          setWaiting(null);
        }}
        onClose={() => setWaiting(null)}
      />
    </>
  );
}

interface KindProps extends FieldsProps {
  change: (patch: Partial<OwnerListingDraft>) => void;
  isLocked: boolean;
  isFirst: boolean;
}

/** The kind of property: the picture tiles, then the narrower questions under the kind chosen. */
function Kind({ draft, errors, update, change, isLocked, isFirst }: KindProps) {
  const category = CATEGORIES.find((option) => option.id === draft.category) ?? CATEGORIES[0];
  // A sale cannot become a PG: picking one would turn it into a rental.
  const categories = CATEGORIES.filter((option) => !(isLocked && draft.purpose === 'sale' && option.id === 'pg'));
  const subtype = SUBTYPE_OPTIONS[draft.propertyType];
  const tiles = <CategoryTiles options={categories} value={draft.category} onChange={(next) => change(categoryPatch(draft, next))} isFirst={isFirst} isEditing={isLocked} />;
  const isUnderCard = isLocked || isWhoFirst(draft.role);
  const legend = isUnderCard && category?.id === 'residential' ? 'What kind of residential property' : (KIND_LEGEND[category?.id ?? ''] ?? 'What kind');
  return (
    <>
      {isFirst ? tiles : <Block title="Property type">{tiles}</Block>}
      {draft.category === 'pg' || !category ? null : (
        <ChoiceGroup
          legend={legend}
          // PostBasics draws its own order of homes; the other boards keep the shared one.
          options={isFirst ? inOrder(category.types, HOME_ORDER) : category.types}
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
    </>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 30 },
  afterCard: { marginTop: 32 },
  afterBanner: { marginTop: 24 },
});
