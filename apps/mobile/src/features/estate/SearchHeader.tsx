import { useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { HOME_DEALS, type HomeDeal } from '@/features/home/homeDeals';
import { projectListParams, withWords } from '@/features/projects/projectSearch';
import { BudgetBars } from '@/features/ui/BudgetBars';
import { Chip } from '@/features/ui/Chip';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { dealInWords, dealOf, dealSearch, searchForWords } from './deals';
import type { ListingPurpose } from './estate.client';
import { filterLabels } from './filterLabels';
import { SaveSearchButton } from './SaveSearchButton';
import { webSearchUrl } from './savedSearch';
import { COMMERCIAL_TYPES, MAX_SEARCH_TEXT, type SearchFilters } from './searchFilters';
import { appliedFilters } from './searchResults';
import { SORT_LABELS, SORT_SHORT } from './SortSheet';

export interface SearchHeaderProps {
  purpose: ListingPurpose;
  filters: SearchFilters;
  onChange: (purpose: ListingPurpose, filters: SearchFilters) => void;
  onOpenFilters: () => void;
}

/** The top of Search: the words, then the filters and the deal as pills. */
export function SearchHeader({ purpose, filters, onChange, onOpenFilters }: SearchHeaderProps) {
  const deal = dealOf(purpose, filters);
  const count = filterLabels(purpose, filters).length;
  const [words, setWords] = useState(filters.q);
  const [shownWords, setShownWords] = useState(filters.q);
  // Back or a new link changes the search under the field: show its words.
  if (filters.q !== shownWords) {
    setShownWords(filters.q);
    setWords(filters.q);
  }

  const type = (next: string) => {
    setWords(next);
    // Emptied, the field must not leave the list narrowed by words nobody can see.
    if (next === '' && filters.q !== '') onChange(purpose, { ...filters, q: '' });
  };

  // A new deal starts a fresh search in the same place, as budgets and types differ per deal.
  const chooseDeal = (next: HomeDeal) => {
    if (next === 'projects') {
      const params = withWords(words, projectListParams(filters.city));
      return router.push({ pathname: '/projects', params });
    }
    const fresh = dealSearch(next, filters.city, filters.q);
    onChange(fresh.purpose, { ...fresh.filters, sort: filters.sort });
  };

  // Words such as "for rent" move the search to that deal; other words keep the one picked.
  const submit = (q: string) => {
    const said = dealInWords(q);
    if (!said || said === purpose) return onChange(purpose, { ...filters, q });
    // Commercial keeps the kind of place picked, as its own To buy and For rent do.
    if (deal === 'commercial') return onChange(said, { ...filters, q, budget: '' });
    const fresh = searchForWords(deal, filters.city, q);
    onChange(fresh.purpose, { ...fresh.filters, sort: filters.sort });
  };

  return (
    <ScreenHeader>
      <SearchPill
        value={words}
        onChangeText={type}
        onSubmit={submit}
        placeholder="Area, project or landmark"
        maxLength={MAX_SEARCH_TEXT}
      />
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.pills}
      >
        <Chip
          label={count > 0 ? `Filters (${count})` : 'Filters'}
          accessibilityLabel={count > 0 ? `Filters, ${count} applied` : 'Filters'}
          isSelected={count > 0}
          isTight
          isOnHeader
          onPress={onOpenFilters}
        />
        {HOME_DEALS.map((option) => (
          <Chip
            key={option.id}
            label={option.label}
            isSelected={option.id === deal}
            isTight
            isOnHeader
            onPress={() => chooseDeal(option.id)}
          />
        ))}
      </ScrollView>
    </ScreenHeader>
  );
}

export interface SearchSummaryProps {
  purpose: ListingPurpose;
  filters: SearchFilters;
  /** "16 for sale", or "Loading…". */
  status: string;
  onOpenSort: () => void;
}

/** What is on, each with a cross that takes it off. */
export function AppliedFilters({
  purpose,
  filters,
  onChange,
}: Pick<SearchHeaderProps, 'purpose' | 'filters' | 'onChange'>) {
  // Commercial's own row of kinds already shows, and changes, a single one.
  const hasOwnKind =
    dealOf(purpose, filters) === 'commercial' &&
    COMMERCIAL_KINDS.some(({ types }) => types.join() === filters.propertyTypes.join());
  const applied = appliedFilters(purpose, filters).filter(
    ({ patch }) => !(hasOwnKind && patch.propertyTypes),
  );
  if (applied.length === 0) return null;
  return (
    <View style={styles.applied}>
      {applied.map(({ label, patch }) => (
        <Chip
          key={label}
          label={label}
          accessibilityLabel={`Remove ${label}`}
          trailingIcon="close"
          isSelected
          onPress={() => onChange(purpose, { ...filters, ...patch })}
        />
      ))}
    </View>
  );
}

const COMMERCIAL_KINDS: { label: string; types: SearchFilters['propertyTypes'] }[] = [
  { label: 'All', types: COMMERCIAL_TYPES },
  { label: 'Office', types: ['commercial_office'] },
  { label: 'Shop', types: ['commercial_shop'] },
  { label: 'Warehouse', types: ['warehouse'] },
];

/** Commercial only: to buy or to rent, and which kind of place. */
export function CommercialPicks({
  purpose,
  filters,
  onChange,
}: Pick<SearchHeaderProps, 'purpose' | 'filters' | 'onChange'>) {
  if (dealOf(purpose, filters) !== 'commercial') return null;
  const chosen = filters.propertyTypes.join();
  // The price bands of a sale do not fit a rent.
  const choose = (next: ListingPurpose) =>
    next !== purpose && onChange(next, { ...filters, budget: '' });
  return (
    <View style={styles.commercial}>
      <BudgetBars
        bars={[
          { label: 'To buy', isSelected: purpose === 'sale', onPress: () => choose('sale') },
          { label: 'For rent', isSelected: purpose === 'rent', onPress: () => choose('rent') },
        ]}
      />
      <View style={styles.kinds}>
        {COMMERCIAL_KINDS.map(({ label, types }) => (
          <Chip
            key={label}
            label={label}
            isSelected={chosen === types.join()}
            onPress={() => onChange(purpose, { ...filters, propertyTypes: [...types] })}
          />
        ))}
      </View>
    </View>
  );
}

/** How many were found, the order, and Save search. */
export function SearchSummary({ purpose, filters, status, onOpenSort }: SearchSummaryProps) {
  const c = useColors();
  // Kept with its search, so it goes when the search changes.
  const url = webSearchUrl(purpose, filters);
  const [note, setNote] = useState({ url: '', text: '' });
  const shownNote = note.url === url ? note.text : '';
  useAnnounce(shownNote);

  return (
    <View style={styles.summary}>
      {/* The two buttons take a second line only when the words do not fit beside them. */}
      <View style={styles.line}>
        <Text
          style={[textStyles.titleSmall, styles.status, { color: c.ink }]}
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
        >
          {status}
          {filters.city.trim() && status ? (
            <Text
              style={[textStyles.note, { color: c.muted }]}
            >{`\nin ${filters.city.trim()}`}</Text>
          ) : null}
        </Text>
        <View style={styles.links}>
          <TextLink
            label={SORT_SHORT[filters.sort]}
            accessibilityLabel={`Sort: ${SORT_LABELS[filters.sort].toLowerCase()}`}
            accessibilityHint="Change the order"
            onPress={onOpenSort}
          />
          <SaveSearchButton
            purpose={purpose}
            filters={filters}
            onNote={(text) => setNote({ url, text })}
          />
        </View>
      </View>
      {shownNote ? (
        <Text style={[textStyles.caption, { color: c.muted }]} accessibilityLiveRegion="polite">
          {shownNote}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  applied: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 12,
    paddingHorizontal: pageEdge,
  },
  commercial: { gap: 8, paddingTop: 12, paddingHorizontal: pageEdge },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bleed: { marginHorizontal: -pageEdge },
  pills: { gap: 8, paddingHorizontal: pageEdge },
  summary: { paddingTop: 16, paddingHorizontal: pageEdge, paddingBottom: 6 },
  line: {
    minHeight: 48,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
  },
  status: { flexGrow: 1, flexShrink: 0, maxWidth: '100%' },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, maxWidth: '100%' },
});
