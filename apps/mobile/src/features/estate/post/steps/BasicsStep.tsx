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
import { SectionTitle } from '@/features/ui/SectionTitle';
import { Explainer, LockedCard, WhoCard } from '../BasicsCards';
import { CategoryTiles } from '../CategoryTiles';
import type { PostAgainNotice } from '../editFlow';
import { ChoiceGroup, Note, type FieldsProps } from '../fields';
import { Block, TipCard } from '../parts';
import { PostAgainBanner } from '../PostAgainBanner';
import { draftCard } from '../draftCard';
import { inOrder, labelOf, named } from '../rowValues';
import type { ReferralCode } from '../useReferralCode';

const PURPOSE_OPTIONS = [
  { value: 'rent', label: 'Rent it out' },
  { value: 'sale', label: 'Sell it' },
] as const;

const KIND_LEGEND: Record<string, string> = {
  residential: 'What kind of home is it?',
  commercial: 'What kind of space is it?',
  plot: 'What kind of land is it?',
};

/** The design's order of the kinds of home, and its shorter names. */
const HOME_ORDER = ['apartment', 'villa', 'duplex', 'independent_house', 'penthouse', 'serviced_apartment', 'builder_floor', 'farmhouse'];
const TYPE_NAMES = { apartment: 'Flat', serviced_apartment: 'Serviced flat', agricultural: 'Farm land' } as const;

const CATEGORY_ORDER = ['residential', 'commercial', 'pg', 'plot'] as const;

interface BasicsProps extends FieldsProps {
  referral: ReferralCode;
  /** A posted listing being edited. */
  isLocked?: boolean;
  postAgain?: PostAgainNotice | null;
  /** What an edit does, said under the fixed answers. */
  explainer?: string;
}

/** An agent or builder is asked who they are first, as is anyone whose answer is fixed. */
export const isWhoFirst = (role: OwnerListingDraft['role']) => role === 'agent' || role === 'builder';

/** Who is posting, rent or sale, and what kind of property it is (mobile posting M1). */
export function BasicsFields({ draft, errors, update, referral, isLocked = false, postAgain = null, explainer = '' }: BasicsProps) {
  // A change that reshapes the later steps waits until the poster confirms it, as on the website.
  const [waiting, setWaiting] = useState<Partial<OwnerListingDraft> | null>(null);
  const change = (patch: Partial<OwnerListingDraft>) => (hasLaterAnswers(draft) ? setWaiting(patch) : update(patch));
  const fields = { draft, errors, update };
  const isWho = !isLocked && isWhoFirst(draft.role);
  const isTilesFirst = !isLocked && !isWho && postAgain === null;
  const want = <Want {...fields} change={change} isLocked={isLocked} />;

  return (
    <>
      {postAgain ? <PostAgainBanner notice={postAgain} name={draftCard(draft).name} /> : null}
      {isLocked ? <LockedCard draft={draft} want={labelOf(PURPOSE_OPTIONS, draft.purpose)} /> : isWho ? <WhoCard {...fields} referral={referral} /> : null}
      {isLocked && explainer ? <Explainer text={explainer} /> : null}
      {isWho ? want : null}
      <Kind {...fields} change={change} isLocked={isLocked} isFirst={isTilesFirst} />
      {isWho ? <Note>{`Buyers will see Posted by ${draft.role} on this listing.`}</Note> : want}
      {isLocked || isWho ? null : (
        <Block>
          <ChoiceGroup
            legend="Who are you?"
            isSegmented
            options={ROLE_OPTIONS}
            value={draft.role}
            onChange={(role) => update(rolePatch(role))}
            error={errors.role}
            hint="Homes posted by owners say so on the listing."
          />
        </Block>
      )}
      {isTilesFirst ? (
        <TipCard icon="document" title="Keep these near you">
          {draft.category === 'pg' ? 'Clear photos, and the rent and beds of each kind of room.' : `Clear photos, the area and ${draft.purpose === 'rent' ? 'the rent' : 'your asking price'}.`}
        </TipCard>
      ) : null}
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

interface AskProps extends FieldsProps {
  change: (patch: Partial<OwnerListingDraft>) => void;
  isLocked: boolean;
}

/** Rent or sale, and what follows from it. A posted listing keeps its rent or sale, so only what follows is asked. */
function Want({ draft, update, change, isLocked }: AskProps) {
  const isSale = draft.purpose === 'sale';
  if (isLocked && !isSale && !asksOccupancy(draft)) return null;
  return (
    <Block>
      {isLocked ? null : (
        <ChoiceGroup legend="What do you want to do?" isSegmented options={PURPOSE_OPTIONS} value={draft.purpose} onChange={(next) => change(purposePatch(draft, next))} />
      )}
      {isSale ? (
        <ChoiceGroup
          legend="Is it new or resale?"
          isSegmented
          options={TRANSACTION_OPTIONS}
          value={draft.transactionType}
          onChange={(transactionType) => update({ transactionType })}
          isOptional
        />
      ) : null}
      {asksOccupancy(draft) ? (
        <ChoiceGroup legend="What are you renting out?" options={OCCUPANCY_OPTIONS} value={draft.occupancy} onChange={(occupancy) => update({ occupancy })} isOptional />
      ) : null}
    </Block>
  );
}

/** The kind of property: the picture tiles, then the narrower questions under the kind chosen. */
function Kind({ draft, errors, update, change, isLocked, isFirst }: AskProps & { isFirst: boolean }) {
  const category = CATEGORIES.find((option) => option.id === draft.category) ?? CATEGORIES[0];
  // A sale cannot become a PG: picking one would turn it into a rental.
  const categories = CATEGORY_ORDER.flatMap((id) => CATEGORIES.filter((option) => option.id === id && !(isLocked && draft.purpose === 'sale' && id === 'pg')));
  const subtype = SUBTYPE_OPTIONS[draft.propertyType];
  const isShop = draft.propertyType === 'commercial_shop';
  return (
    <>
      {isFirst ? null : (
        <View style={styles.title}>
          <SectionTitle title="Property type" />
        </View>
      )}
      <CategoryTiles options={categories} value={draft.category} onChange={(next) => change(categoryPatch(draft, next))} isRow={!isFirst} />
      {(draft.category === 'pg' || !category) && !subtype && !isShop ? null : (
        <Block>
          {draft.category === 'pg' || !category ? null : (
            <ChoiceGroup
              legend={KIND_LEGEND[category.id] ?? 'What kind is it?'}
              options={named(inOrder(category.types, HOME_ORDER), TYPE_NAMES)}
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
              isOptional={draft.category !== 'commercial' && draft.category !== 'plot'}
            />
          ) : null}
          {isShop ? (
            <ChoiceGroup legend="Where is the shop?" options={LOCATED_IN_OPTIONS} value={draft.locatedIn} onChange={(locatedIn) => update({ locatedIn })} isOptional />
          ) : null}
        </Block>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // With the cards' own gap, the space the design keeps before a section.
  title: { marginTop: 8 },
});
