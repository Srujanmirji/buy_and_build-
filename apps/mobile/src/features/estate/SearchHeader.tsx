import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { TextLink } from '@/features/ui/TextLink';
import { useColors } from '@/lib/useColors';
import { pageEdge, textStyles } from '@/lib/theme';
import { LISTING_DEALS, dealOf, dealSearch, type ListingDeal } from './deals';
import type { ListingPurpose } from './estate.client';
import { filterLabels } from './filterLabels';
import { SaveSearchButton } from './SaveSearchButton';
import { webSearchUrl } from './savedSearch';
import { MAX_SEARCH_TEXT, type SearchFilters } from './searchFilters';
import { SORT_LABELS } from './SortSheet';

export interface SearchHeaderProps {
  purpose: ListingPurpose;
  filters: SearchFilters;
  /** "4 homes for sale" or "Loading homes for sale"; empty when the message below says it. */
  status: string;
  onChange: (purpose: ListingPurpose, filters: SearchFilters) => void;
  onOpenFilters: () => void;
  onOpenSort: () => void;
}

/** The top of Search: words, deal, then Filters, order and Save search, and how many were found. */
export function SearchHeader({ purpose, filters, status, onChange, onOpenFilters, onOpenSort }: SearchHeaderProps) {
  const c = useColors();
  const deal = dealOf(purpose, filters);
  const [words, setWords] = useState(filters.q);
  const [shownWords, setShownWords] = useState(filters.q);
  // Back or a new link changes the search under the field: show its words.
  if (filters.q !== shownWords) {
    setShownWords(filters.q);
    setWords(filters.q);
  }
  // Kept with its search, so it goes when the search changes.
  const url = webSearchUrl(purpose, filters);
  const [note, setNote] = useState({ url: '', text: '' });
  const count = filterLabels(purpose, filters).length;
  const order = SORT_LABELS[filters.sort];

  const type = (next: string) => {
    setWords(next);
    // Emptied, the field must not leave the list narrowed by words nobody can see.
    if (next === '' && filters.q !== '') onChange(purpose, { ...filters, q: '' });
  };

  // A new deal starts a fresh search in the same place, as budgets and types differ per deal.
  const chooseDeal = (next: ListingDeal) => {
    const fresh = dealSearch(next, filters.city, filters.q);
    onChange(fresh.purpose, { ...fresh.filters, sort: filters.sort });
  };

  return (
    <View>
      <ScreenHeader title="Search" />
      <View style={styles.body}>
        <SearchPill
          value={words}
          onChangeText={type}
          onSubmit={(q) => onChange(purpose, { ...filters, q })}
          placeholder="Locality, project or landmark"
          maxLength={MAX_SEARCH_TEXT}
        />

        <View style={styles.deals} accessibilityRole="tablist" accessibilityLabel="Deal type">
          {LISTING_DEALS.map((option) => (
            <Chip
              key={option.id}
              label={option.label}
              isSelected={option.id === deal}
              onPress={() => chooseDeal(option.id)}
            />
          ))}
        </View>

        <View style={styles.toolbar}>
          <TextLink
            variant="toolbar"
            icon="filter"
            label={count > 0 ? `Filters · ${count}` : 'Filters'}
            accessibilityLabel={count > 0 ? `Filters, ${count} applied` : 'Filters'}
            onPress={onOpenFilters}
          />
          <TextLink
            variant="toolbar"
            trailingIcon="chevronDown"
            label={order}
            accessibilityLabel={`Sort: ${order.toLowerCase()}`}
            accessibilityHint="Change the order"
            onPress={onOpenSort}
          />
          <SaveSearchButton purpose={purpose} filters={filters} onNote={(text) => setNote({ url, text })} />
        </View>
        {note.text && note.url === url ? (
          <Text style={[textStyles.captionRow, { color: c.muted }]} accessibilityLiveRegion="polite">
            {note.text}
          </Text>
        ) : null}

        {status ? (
          <Text
            style={[textStyles.groupLabel, styles.status, { color: c.muted }]}
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {status}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The design centres the title in a 48 high row: 7 under it, then the 16 drawn.
  body: { paddingTop: 16, paddingHorizontal: pageEdge },
  deals: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // Wraps on a narrow phone or at large text rather than cutting a word off.
  toolbar: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 4 },
  status: { marginTop: 24, marginBottom: 16 },
});
