import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useDebounced } from '@/features/home/useCitySearch';
import { BudgetBars } from '@/features/ui/BudgetBars';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { useReduceMotion } from '@/lib/motion';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { ChoiceBoxes } from './ChoiceBoxes';
import { dealOf, dealSearch, type ListingDeal } from './deals';
import type { ListingPurpose } from './estate.client';
import { filterLabels } from './filterLabels';
import { propertyTypeLabel } from './listingDisplay';
import { MoreFilters, Section, type SetFilter } from './MoreFilters';
import { CHECKED_POSTERS, NO_MORE, POSTED_BY, isCheckedOnly, moreLabels } from './filterChoices';
import {
  BUDGETS,
  COMMERCIAL_TYPES,
  MAX_SEARCH_TEXT,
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

const FURNISHING = [
  { id: 'fully_furnished', label: 'Furnished' },
  { id: 'semi_furnished', label: 'Semi-furnished' },
  { id: 'unfurnished', label: 'Unfurnished' },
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
  buy: [...HOME_TYPES, ...PLOT_TYPES, 'farmhouse', 'serviced_apartment'],
  rent: [...HOME_TYPES, ...PLOT_TYPES, 'farmhouse', 'serviced_apartment'],
  pg: [],
  commercial: COMMERCIAL_TYPES,
};

const BUDGET_TITLE: Record<ListingDeal, string> = {
  buy: 'Budget',
  rent: 'Monthly rent',
  pg: 'Rent for one bed',
  commercial: 'Budget',
};

/** Under the title: which of the four searches this narrows. */
const DEAL_WORDS: Record<ListingDeal, string> = {
  buy: 'For sale',
  rent: 'For rent',
  pg: 'PG and hostels',
  commercial: 'Commercial, for sale',
};
const SHOW_WORDS: Record<ListingDeal, string> = {
  buy: 'Show homes',
  rent: 'Show homes',
  pg: 'Show PGs',
  commercial: 'Show places',
};

/** Under "More filters": what is behind it for this kind of search. */
const MORE_WORDS = {
  home: 'RERA, ownership, area, floor, amenities',
  land: 'RERA, area, facing, amenities',
  commercial: 'Area, parking, facing, amenities',
  pg: 'Room sharing, amenities',
};
const RENT_WORDS = 'Tenants, pets, area, floor, amenities';
const COUNT_AFTER_MS = 300;

export interface FilterSheetProps {
  isVisible: boolean;
  purpose: ListingPurpose;
  filters: SearchFilters;
  onApply: (next: SearchFilters) => void;
  onClose: () => void;
}

/**
 * The filters, a full page over Search. Edits are a draft until "Show homes",
 * so Close really cancels; the count is the API's own for the draft. Only
 * filters the API supports and that fit the kind of property are offered; sort
 * lives on the results row. "More filters" is a second page of the same draft,
 * and Android Back leaves it before it closes the sheet.
 */
export function FilterSheet({ isVisible, purpose, filters, onApply, onClose }: FilterSheetProps) {
  const c = useColors();
  const isReduced = useReduceMotion();
  // Mounted while the page is closed, so no layout animation: it would reach other sheets.
  const cover = useKeyboardCover(false);
  const lifted = process.env.EXPO_OS === 'ios' ? cover : 0;
  const [draft, setDraft] = useState(filters);
  const [wasVisible, setWasVisible] = useState(isVisible);
  const [isMore, setMore] = useState(false);
  const [words, setWords] = useState(filters.q);
  // Counted after a pause, not at every letter. Read from the box itself: Android's
  // Back closes the keyboard without leaving it.
  const typed = words.trim();
  const paused = useDebounced(typed, COUNT_AFTER_MS);
  // The search's own words need no pause: opening shows their count at once.
  const settled = typed === filters.q.trim() ? typed : paused;
  // Each opening starts from the search, not from a draft that was closed.
  if (isVisible !== wasVisible) {
    setWasVisible(isVisible);
    if (isVisible) {
      setDraft(filters);
      setWords(filters.q);
      setMore(false);
    }
  }
  const deal = dealOf(purpose, filters);
  // What the draft will really ask: a choice hidden by a later one does not narrow it.
  const asked = fitting(purpose, { ...draft, q: settled });
  const offered = offeredFilters(purpose, draft);
  const moreCount = moreLabels(asked).length;
  const preview = useListings(purpose, asked, isVisible);
  const set = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  // Reset keeps what this search is (deal, place, words, order), clears the rest.
  const reset = () => {
    if (isMore) return setDraft({ ...draft, ...NO_MORE });
    setWords(filters.q);
    setDraft({ ...dealSearch(deal, filters.city, filters.q).filters, sort: filters.sort });
  };

  // Older words' count is not shown against the ones now in the box.
  const total = settled === typed ? preview.data?.total : undefined;
  const isPg = deal === 'pg';
  const isCommercial = deal === 'commercial';
  const countLine = total === undefined ? undefined : countWords(deal, total);
  const moreWords =
    purpose === 'rent' && offered.kind === 'home' ? RENT_WORDS : MORE_WORDS[offered.kind];

  return (
    <Modal
      visible={isVisible}
      animationType={isReduced ? 'fade' : 'slide'}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => (isMore ? setMore(false) : onClose())}
    >
      <View style={[styles.page, { backgroundColor: c.surface, paddingBottom: lifted }]}>
        {/* Close and Reset stay in reach however far the filters are scrolled. */}
        <ScreenHeader
          isPinned
          leading={isMore ? 'back' : 'close'}
          onLeading={isMore ? () => setMore(false) : onClose}
          title={isMore ? 'More filters' : 'Filters'}
          subtitle={
            deal === 'commercial' && purpose === 'rent' ? 'Commercial, for rent' : DEAL_WORDS[deal]
          }
          right={<TextLink label="Reset" onPress={reset} isAtEnd isOnHeader />}
        />
        {/* Keyed, so each page starts at its top. */}
        <ScrollView
          key={isMore ? 'more' : 'first'}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          {isMore ? (
            <>
              <Chosen labels={filterLabels(purpose, { ...asked, ...NO_MORE })} />
              <MoreFilters purpose={purpose} draft={draft} set={set} />
            </>
          ) : (
            <>
              <TextField
                label={isPg ? 'College, office or area' : 'Area or landmark'}
                value={words}
                onChangeText={setWords}
                placeholder={filters.city ? `Anywhere in ${filters.city}` : 'Anywhere'}
                maxLength={MAX_SEARCH_TEXT}
                autoCorrect={false}
                returnKeyType="done"
              />

              {isPg ? <WhoFor draft={draft} set={set} /> : null}

              <Section title={BUDGET_TITLE[deal]}>
                <BudgetBars
                  bars={BUDGETS[purpose].map((band) => ({
                    ...(BUDGET_WORDS[band.id] ?? { label: band.label }),
                    isSelected: draft.budget === band.id,
                    onPress: () => set('budget', draft.budget === band.id ? '' : band.id),
                  }))}
                />
              </Section>

              {isPg ? (
                <Section title="Food">
                  <View style={[styles.card, { backgroundColor: c.page }]}>
                    <ToggleRow
                      label="Meals included"
                      detail="At least one meal a day in the rent"
                      isOn={draft.hasMeals}
                      onChange={(isOn) => set('hasMeals', isOn)}
                    />
                  </View>
                </Section>
              ) : null}

              {!offered.isHome ? null : (
                <Section title="Bedrooms">
                  <ChoiceBoxes
                    question="Bedrooms"
                    role="checkbox"
                    height={52}
                    textStyle={textStyles.rowTitle}
                    options={BEDROOMS}
                    isOn={(id) => draft.bedrooms.includes(id)}
                    onPress={(id) => set('bedrooms', toggled(draft.bedrooms, id))}
                  />
                  <Text style={[textStyles.note, styles.note, { color: c.muted }]}>
                    Pick more than one if you like.
                  </Text>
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
                          set(
                            'propertyTypes',
                            isCommercial && next.length === 0 ? COMMERCIAL_TYPES : next,
                          );
                        }}
                      />
                    ))}
                  </View>
                </Section>
              ) : null}

              {!offered.hasFurnishing ? null : (
                <Section title={isPg ? 'Room comes' : 'Furnishing'}>
                  <View style={styles.chips}>
                    {FURNISHING.map(({ id, label }) => (
                      <Chip
                        key={id}
                        role="checkbox"
                        label={label}
                        accessibilityLabel={`Furnishing: ${label}`}
                        isSelected={draft.furnishing.includes(id)}
                        onPress={() => set('furnishing', toggled(draft.furnishing, id))}
                      />
                    ))}
                  </View>
                </Section>
              )}

              <View style={[styles.card, { backgroundColor: c.page }]}>
                <DisclosureRow
                  title="More filters"
                  subtitle={moreWords}
                  value={moreCount > 0 ? `${moreCount} set` : undefined}
                  onPress={() => setMore(true)}
                />
              </View>

              <Section title="Posted by">
                <View style={styles.chips}>
                  {POSTED_BY.map(({ id, label }) => (
                    <Chip
                      key={id}
                      role="checkbox"
                      label={label}
                      accessibilityLabel={`Posted by: ${label}`}
                      isSelected={draft.posted.includes(id)}
                      onPress={() => set('posted', toggled(draft.posted, id))}
                    />
                  ))}
                </View>
              </Section>

              <Section title="Show only">
                <Switches isPg={isPg} draft={draft} set={set} />
              </Section>
            </>
          )}
        </ScrollView>
        <StickyAction
          isLifted={lifted > 0}
          price={countLine}
          note={countLine && (total === 1 ? 'matches your picks' : 'match your picks')}
        >
          <Button
            label={SHOW_WORDS[deal]}
            accessibilityLabel={countLine ? `${SHOW_WORDS[deal]}, ${countLine}` : SHOW_WORDS[deal]}
            onPress={() => onApply({ ...asked, q: typed })}
            // Words just typed can be searched without waiting for their count.
            isLoading={typed === filters.q.trim() && preview.isFetching && total === undefined}
          />
        </StickyAction>
      </View>
    </Modal>
  );
}

/** On the second page, what the first one is already set to. */
function Chosen({ labels }: { labels: string[] }) {
  const c = useColors();
  if (labels.length === 0) return null;
  return (
    <View style={styles.chips}>
      {labels.map((label) => (
        <View key={label} style={[styles.chosen, { backgroundColor: c.tint }]}>
          <Text style={[textStyles.noteStrong, { color: c.ink }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

function WhoFor({ draft, set }: { draft: SearchFilters; set: SetFilter }) {
  const c = useColors();
  return (
    <Section title="Who is it for?">
      <ChoiceBoxes
        question="Who is it for?"
        role="radio"
        height={60}
        textStyle={textStyles.rowTitle}
        options={PG_FOR}
        isOn={(id) => draft.pgFor === id}
        onPress={(id) => set('pgFor', id)}
      />
      <Text style={[textStyles.note, styles.note, { color: c.muted }]}>
        PGs open to everyone are shown too.
      </Text>
    </Section>
  );
}

function Switches({ isPg, draft, set }: { isPg: boolean; draft: SearchFilters; set: SetFilter }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <ToggleRow
        label="Posted by owners"
        detail={isPg ? 'Talk to the person who runs it' : 'No agents or builders'}
        isOn={draft.isOwnerOnly}
        onChange={(isOn) => set('isOwnerOnly', isOn)}
      />
      <ToggleRow
        label="With photos"
        detail={isPg ? 'Hide PGs with no pictures' : 'Hide ones with no pictures'}
        isOn={draft.hasPhotosOnly}
        onChange={(isOn) => set('hasPhotosOnly', isOn)}
      />
      <ToggleRow
        label="Checked by Buy N Build"
        detail="Owners and agents we have checked"
        isOn={isCheckedOnly(draft.posted)}
        onChange={(isOn) => set('posted', isOn ? CHECKED_POSTERS : [])}
      />
      <ToggleRow
        label="Ownership checked"
        detail="Our team has seen a document showing who owns it"
        isOn={draft.isOwnershipChecked}
        onChange={(isOn) => set('isOwnershipChecked', isOn)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingTop: 16, paddingHorizontal: pageEdge, paddingBottom: 32, gap: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chosen: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  card: { paddingHorizontal: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  note: { marginTop: 8 },
});
