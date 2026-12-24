import { useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { useColors } from '@/lib/useColors';
import { pageEdge, textStyles } from '@/lib/theme';
import { dealOf, dealSearch, resultCount, type ListingDeal } from './deals';
import type { ListingPurpose } from './estate.client';
import { propertyTypeLabel } from './listingDisplay';
import { BUDGETS, COMMERCIAL_TYPES, PLOT_TYPES, toggled, type PgFor, type SearchFilters } from './searchFilters';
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
 * The filters, a full page over Search. Edits are a draft until "Show N homes",
 * so Close really cancels; the count is the API's own for the draft. Only
 * filters the API supports are offered; sort lives on the results row.
 */
export function FilterSheet({ isVisible, purpose, filters, onApply, onClose }: FilterSheetProps) {
  const c = useColors();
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
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.page, { backgroundColor: c.page }]}>
        {/* Close and Reset stay in reach however far the filters are scrolled. */}
        <ScreenHeader
          isPinned
          leading="close"
          onLeading={onClose}
          right={<TextLink label="Reset" onPress={reset} isAtEnd />}
        />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Text style={[textStyles.title, styles.title, { color: c.ink }]} accessibilityRole="header">
            Filters
          </Text>

          <Section title={BUDGET_TITLE[deal]} isFirst>
            {BUDGETS[purpose].map((band) => (
              <Chip
                key={band.id}
                label={band.label}
                isSelected={draft.budget === band.id}
                onPress={() => set('budget', draft.budget === band.id ? '' : band.id)}
              />
            ))}
          </Section>

          {isPg || isCommercial ? null : (
            <Section title="Bedrooms">
              {BEDROOMS.map((option) => (
                <Chip
                  key={option.id}
                  label={option.label}
                  isSelected={draft.bedrooms.includes(option.id)}
                  onPress={() => set('bedrooms', toggled(draft.bedrooms, option.id))}
                />
              ))}
            </Section>
          )}

          {DEAL_TYPES[deal].length > 0 ? (
            <Section title="Property type">
              {DEAL_TYPES[deal].map((id) => (
                <Chip
                  key={id}
                  label={propertyTypeLabel(id)}
                  isSelected={draft.propertyTypes.includes(id)}
                  onPress={() => {
                    const next = toggled(draft.propertyTypes, id);
                    // Commercial with none ticked still means commercial, not every type.
                    set('propertyTypes', isCommercial && next.length === 0 ? COMMERCIAL_TYPES : next);
                  }}
                />
              ))}
            </Section>
          ) : null}

          {isCommercial ? null : (
            <Section title="Furnishing">
              {FURNISHING.map((option) => (
                <Chip
                  key={option.id}
                  label={option.label}
                  isSelected={draft.furnishing.includes(option.id)}
                  onPress={() => set('furnishing', toggled(draft.furnishing, option.id))}
                />
              ))}
            </Section>
          )}

          <View style={styles.toggles}>
            <ToggleRow label="Posted by owners" isOn={draft.isOwnerOnly} onChange={(isOn) => set('isOwnerOnly', isOn)} />
            <ToggleRow label="With photos only" isOn={draft.hasPhotosOnly} onChange={(isOn) => set('hasPhotosOnly', isOn)} />
            {/* Not drawn, but they work today: below everything the design shows. */}
            <ToggleRow
              label="Verified sellers only"
              isOn={draft.isVerifiedOnly}
              onChange={(isOn) => set('isVerifiedOnly', isOn)}
            />
            {isPg ? (
              <ToggleRow label="Meals included" isOn={draft.hasMeals} onChange={(isOn) => set('hasMeals', isOn)} />
            ) : null}
          </View>

          {isPg ? (
            <Section title="Who it's for">
              {PG_FOR.map((option) => (
                <Chip
                  key={option.id || 'anyone'}
                  label={option.label}
                  isSelected={draft.pgFor === option.id}
                  onPress={() => set('pgFor', option.id)}
                />
              ))}
            </Section>
          ) : null}
        </ScrollView>
        <StickyAction>
          <Button
            label={total === undefined ? 'Show results' : `Show ${resultCount(deal, total)}`}
            onPress={() => onApply(draft)}
            isLoading={preview.isFetching && total === undefined}
          />
        </StickyAction>
      </View>
    </Modal>
  );
}

function Section({ title, isFirst = false, children }: { title: string; isFirst?: boolean; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={isFirst ? styles.firstSection : styles.section}>
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: pageEdge, paddingBottom: 32 },
  title: { marginTop: 12 },
  firstSection: { marginTop: 32 },
  section: { marginTop: 44 },
  chips: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggles: { marginTop: 36 },
});
