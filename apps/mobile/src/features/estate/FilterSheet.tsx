import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BudgetBars } from '@/features/ui/BudgetBars';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Icon } from '@/features/ui/Icon';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { useReduceMotion } from '@/lib/motion';
import { useColors } from '@/lib/useColors';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { ChoiceBoxes } from './ChoiceBoxes';
import { dealOf, dealSearch, type ListingDeal } from './deals';
import type { ListingPurpose } from './estate.client';
import { filterLabels } from './filterLabels';
import { propertyTypeLabel } from './listingDisplay';
import { MoreFilters, Section, type SetFilter } from './MoreFilters';
import { NO_MORE, moreLabels } from './filterChoices';
import {
  BUDGETS,
  COMMERCIAL_TYPES,
  PLOT_TYPES,
  fitting,
  offeredFilters,
  toggled,
  type PgFor,
  type SearchFilters,
} from './searchFilters';
import { BUDGET_WORDS, countWords } from './searchResults';
import { useListings } from './useListings';

type PropertyType = SearchFilters['propertyTypes'][number];

const BEDROOMS = [
  { id: '0', label: '1 RK' },
  { id: '1', label: '1' },
  { id: '2', label: '2' },
  { id: '3', label: '3' },
  { id: '4', label: '4+' },
];

// Weighted so the longest word fits on one line, as drawn.
const FURNISHING = [
  { id: 'fully_furnished', label: 'Furnished', weight: 1 },
  { id: 'semi_furnished', label: 'Semi-furnished', weight: 1.3 },
  { id: 'unfurnished', label: 'Unfurnished', weight: 1.12 },
] as const;

const PG_FOR: readonly { id: PgFor; label: string }[] = [
  { id: '', label: 'Anyone' },
  { id: 'men', label: 'Men' },
  { id: 'women', label: 'Women' },
];

const HOME_TYPES: readonly PropertyType[] = [
  'apartment',
  'builder_floor',
  'villa',
  'duplex',
  'independent_house',
  'penthouse',
];

/** The types each deal offers to narrow by, in the design's order; PGs have none. */
const DEAL_TYPES: Record<ListingDeal, readonly PropertyType[]> = {
  buy: [...HOME_TYPES, ...PLOT_TYPES, 'farmhouse'],
  rent: [...HOME_TYPES, 'serviced_apartment'],
  pg: [],
  commercial: COMMERCIAL_TYPES,
};

const BUDGET_TITLE: Record<ListingDeal, string> = {
  buy: 'Budget',
  rent: 'Monthly rent',
  pg: 'Rent per bed',
  commercial: 'Budget',
};

/** Under "More filters": what is behind it for this kind of search. */
const MORE_WORDS = {
  home: 'Area, bathrooms, floor, facing, amenities',
  land: 'Area, facing, amenities',
  commercial: 'Area, parking, facing, amenities',
  pg: 'Amenities',
};
const RENT_WORDS = 'Tenants, pets, area, floor, amenities';

export interface FilterSheetProps {
  isVisible: boolean;
  purpose: ListingPurpose;
  filters: SearchFilters;
  onApply: (next: SearchFilters) => void;
  onClose: () => void;
}

/**
 * The filters, a full page over Search. Edits are a draft until "Show N for sale",
 * so Close really cancels; the count is the API's own for the draft. Only
 * filters the API supports and that fit the kind of property are offered; sort
 * lives on the results row. "More filters" is a second page of the same draft,
 * and Android Back leaves it before it closes the sheet.
 */
export function FilterSheet({ isVisible, purpose, filters, onApply, onClose }: FilterSheetProps) {
  const c = useColors();
  const isReduced = useReduceMotion();
  const [draft, setDraft] = useState(filters);
  const [wasVisible, setWasVisible] = useState(isVisible);
  const [isMore, setMore] = useState(false);
  // Each opening starts from the search, not from a draft that was closed.
  if (isVisible !== wasVisible) {
    setWasVisible(isVisible);
    if (isVisible) {
      setDraft(filters);
      setMore(false);
    }
  }
  const deal = dealOf(purpose, filters);
  // What the draft will really ask: a choice hidden by a later one does not narrow it.
  const asked = fitting(purpose, draft);
  const offered = offeredFilters(purpose, draft);
  const moreCount = moreLabels(asked).length;
  const preview = useListings(purpose, asked, isVisible);
  const set = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  // Reset keeps what this search is (deal, place, words, order), clears the rest.
  const reset = () =>
    setDraft(
      isMore
        ? { ...draft, ...NO_MORE }
        : { ...dealSearch(deal, filters.city, filters.q).filters, sort: filters.sort },
    );

  const total = preview.data?.total;
  const isPg = deal === 'pg';
  const isCommercial = deal === 'commercial';
  const moreWords = purpose === 'rent' && offered.kind === 'home' ? RENT_WORDS : MORE_WORDS[offered.kind];

  return (
    <Modal
      visible={isVisible}
      animationType={isReduced ? 'fade' : 'slide'}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => (isMore ? setMore(false) : onClose())}
    >
      <View style={[styles.page, { backgroundColor: c.page }]}>
        {/* Close and Reset stay in reach however far the filters are scrolled. */}
        <ScreenHeader
          isPinned
          tone="properties"
          leading={isMore ? 'back' : 'close'}
          onLeading={isMore ? () => setMore(false) : onClose}
          title={isMore ? 'More filters' : 'Filters'}
          right={<TextLink label="Reset" onPress={reset} isAtEnd />}
        />
        {/* Keyed, so each page starts at its top. */}
        <ScrollView key={isMore ? 'more' : 'first'} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {isMore ? (
            <>
              <Chosen labels={filterLabels(purpose, { ...asked, ...NO_MORE })} />
              <MoreFilters purpose={purpose} draft={draft} set={set} />
            </>
          ) : (
            <>
              <Section title={BUDGET_TITLE[deal]}>
                <BudgetBars
                  sides={10}
                  shortest={isPg ? 100 : 92}
                  step={isPg ? 26 : 28}
                  bars={BUDGETS[purpose].map((band) => ({
                    ...(BUDGET_WORDS[band.id] ?? { label: band.label }),
                    isSelected: draft.budget === band.id,
                    onPress: () => set('budget', draft.budget === band.id ? '' : band.id),
                  }))}
                />
              </Section>

              {isPg ? <PgSections draft={draft} set={set} /> : null}

              {!offered.isHome ? null : (
                <Section title="Bedrooms">
                  <ChoiceBoxes
                    question="Bedrooms"
                    role="checkbox"
                    height={60}
                    textStyle={textStyles.heading}
                    options={BEDROOMS}
                    isOn={(id) => draft.bedrooms.includes(id)}
                    onPress={(id) => set('bedrooms', toggled(draft.bedrooms, id))}
                  />
                </Section>
              )}

              {DEAL_TYPES[deal].length > 0 ? (
                <Section title="Property type">
                  <View style={styles.chips}>
                    {DEAL_TYPES[deal].map((id) => (
                      <Chip
                        key={id}
                        role="checkbox"
                        label={propertyTypeLabel(id)}
                        isSelected={draft.propertyTypes.includes(id)}
                        onPress={() => {
                          const next = toggled(draft.propertyTypes, id);
                          // Commercial with none ticked still means commercial, not every type.
                          set('propertyTypes', isCommercial && next.length === 0 ? COMMERCIAL_TYPES : next);
                        }}
                      />
                    ))}
                  </View>
                </Section>
              ) : null}

              {!offered.hasFurnishing ? null : (
                <Section title="Furnishing">
                  <ChoiceBoxes
                    question="Furnishing"
                    role="checkbox"
                    height={52}
                    textStyle={textStyles.labelSmall}
                    options={FURNISHING}
                    isOn={(id) => draft.furnishing.includes(id)}
                    onPress={(id) => set('furnishing', toggled(draft.furnishing, id))}
                  />
                </Section>
              )}

              <View>
                <View style={[styles.card, styles.more, { borderColor: c.line }]}>
                  <DisclosureRow
                    title="More filters"
                    subtitle={moreWords}
                    value={moreCount > 0 ? `${moreCount} set` : undefined}
                    onPress={() => setMore(true)}
                  />
                </View>
                <Switches draft={draft} set={set} />
              </View>
            </>
          )}
        </ScrollView>
        <StickyAction>
          <Button
            label={total === undefined ? 'Show results' : `Show ${countWords(deal, total)}`}
            onPress={() => onApply(asked)}
            isLoading={preview.isFetching && total === undefined}
          />
        </StickyAction>
      </View>
    </Modal>
  );
}

/**
 * On the second page, what the first one is already set to, on more of the
 * header's tint. It scrolls, so that large text does not pin half the screen.
 */
function Chosen({ labels }: { labels: string[] }) {
  const c = useColors();
  if (labels.length === 0) return null;
  return (
    <View style={[styles.chips, styles.band, { backgroundColor: c.propertiesPale }]}>
      {labels.map((label) => (
        <View key={label} style={[styles.chosen, { backgroundColor: c.page }]}>
          <Text style={[textStyles.noteStrong, { color: c.ink }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Who a PG is for, and whether it feeds them. */
function PgSections({ draft, set }: { draft: SearchFilters; set: SetFilter }) {
  const c = useColors();
  return (
    <Section title="Who it’s for">
      <ChoiceBoxes
        question="Who it’s for"
        role="radio"
        height={64}
        textStyle={textStyles.label}
        options={PG_FOR}
        isOn={(id) => draft.pgFor === id}
        onPress={(id) => set('pgFor', id)}
      />
      <View style={[styles.card, styles.meals, { backgroundColor: c.propertiesPale, borderColor: c.line }]}>
        <Icon name="meals" size={24} color={c.ink} />
        <View style={styles.mealsRow}>
          <ToggleRow label="Meals included" isOn={draft.hasMeals} onChange={(isOn) => set('hasMeals', isOn)} />
        </View>
      </View>
    </Section>
  );
}

function Switches({ draft, set }: { draft: SearchFilters; set: SetFilter }) {
  const c = useColors();
  const divided = [styles.divided, { borderColor: c.line }];
  return (
    <View style={[styles.card, { borderColor: c.line }]}>
      <ToggleRow label="Verified sellers only" isOn={draft.isVerifiedOnly} onChange={(isOn) => set('isVerifiedOnly', isOn)} />
      <View style={divided}>
        <ToggleRow label="Posted by owners" isOn={draft.isOwnerOnly} onChange={(isOn) => set('isOwnerOnly', isOn)} />
      </View>
      <View style={divided}>
        <ToggleRow label="With photos only" isOn={draft.hasPhotosOnly} onChange={(isOn) => set('hasPhotosOnly', isOn)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingTop: 24, paddingHorizontal: pageEdge, paddingBottom: 32, gap: 32 },
  band: { marginTop: -24, marginHorizontal: -pageEdge, paddingHorizontal: pageEdge, paddingBottom: 20 },
  chosen: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.control, borderCurve: 'continuous' },
  more: { marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { paddingHorizontal: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  meals: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  mealsRow: { flex: 1 },
  divided: { borderTopWidth: 1 },
});
