import { useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BudgetBars } from '@/features/ui/BudgetBars';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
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
import { propertyTypeLabel } from './listingDisplay';
import { BUDGETS, COMMERCIAL_TYPES, PLOT_TYPES, toggled, type PgFor, type SearchFilters } from './searchFilters';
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
 * filters the API supports are offered; sort lives on the results row.
 */
export function FilterSheet({ isVisible, purpose, filters, onApply, onClose }: FilterSheetProps) {
  const c = useColors();
  const isReduced = useReduceMotion();
  const [draft, setDraft] = useState(filters);
  const [wasVisible, setWasVisible] = useState(isVisible);
  // Each opening starts from the search, not from a draft that was closed.
  if (isVisible !== wasVisible) {
    setWasVisible(isVisible);
    if (isVisible) setDraft(filters);
  }
  const deal = dealOf(purpose, filters);
  const preview = useListings(purpose, draft, isVisible);
  const set = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  // Reset keeps what this search is (deal, place, words, order), clears the rest.
  const reset = () =>
    setDraft({ ...dealSearch(deal, filters.city, filters.q).filters, sort: filters.sort });

  const total = preview.data?.total;
  const isPg = deal === 'pg';
  const isCommercial = deal === 'commercial';

  return (
    <Modal
      visible={isVisible}
      animationType={isReduced ? 'fade' : 'slide'}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.page, { backgroundColor: c.page }]}>
        {/* Close and Reset stay in reach however far the filters are scrolled. */}
        <ScreenHeader
          isPinned
          tone="properties"
          leading="close"
          onLeading={onClose}
          title="Filters"
          right={<TextLink label="Reset" onPress={reset} isAtEnd />}
        />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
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

          {isPg || isCommercial ? null : (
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

          {isCommercial ? null : (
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

          <Switches draft={draft} set={set} />
        </ScrollView>
        <StickyAction>
          <Button
            label={total === undefined ? 'Show results' : `Show ${countWords(deal, total)}`}
            onPress={() => onApply(draft)}
            isLoading={preview.isFetching && total === undefined}
          />
        </StickyAction>
      </View>
    </Modal>
  );
}

type SetFilter = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => void;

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

function Section({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View>
      <Text style={[textStyles.heading, styles.sectionTitle, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingTop: 24, paddingHorizontal: pageEdge, paddingBottom: 32, gap: 32 },
  sectionTitle: { marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { paddingHorizontal: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  meals: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  mealsRow: { flex: 1 },
  divided: { borderTopWidth: 1 },
});
