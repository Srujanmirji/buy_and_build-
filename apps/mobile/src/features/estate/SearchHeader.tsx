import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { fonts, pageEdge, scale, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { BarButton } from './BarButton';
import { LISTING_DEALS, dealOf, dealSearch, type ListingDeal } from './deals';
import type { ListingPurpose } from './estate.client';
import { filterLabels } from './filterLabels';
import { SaveSearchButton } from './SaveSearchButton';
import { webSearchUrl } from './savedSearch';
import { MAX_SEARCH_TEXT, type SearchFilters } from './searchFilters';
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
  const chooseDeal = (next: ListingDeal) => {
    const fresh = dealSearch(next, filters.city, filters.q);
    onChange(fresh.purpose, { ...fresh.filters, sort: filters.sort });
  };

  return (
    <ScreenHeader>
      <SearchPill
        value={words}
        onChangeText={type}
        onSubmit={(q) => onChange(purpose, { ...filters, q })}
        placeholder="Area, project or landmark"
        maxLength={MAX_SEARCH_TEXT}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.pills}
      >
        <Chip
          label={count > 0 ? `Filters (${count})` : 'Filters'}
          accessibilityLabel={count > 0 ? `Filters, ${count} applied` : 'Filters'}
          isSelected={count > 0}
          onPress={onOpenFilters}
        />
        {LISTING_DEALS.map((option) => (
          <Chip
            key={option.id}
            label={option.label}
            isSelected={option.id === deal}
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

/** How many were found, the order, and Save search. */
export function SearchSummary({ purpose, filters, status, onOpenSort }: SearchSummaryProps) {
  const c = useColors();
  // Commercial's count is drawn smaller, so that its longer words stay on the line.
  const isCommercial = dealOf(purpose, filters) === 'commercial';
  const countStyle = isCommercial ? [textStyles.rowTitle, styles.longCount] : textStyles.titleSmall;
  // Below the drawn width, the gaps close up too: "16 commercial spaces" is a few points short at 360.
  const isTight = isCommercial && scale < 1;
  // Kept with its search, so it goes when the search changes.
  const url = webSearchUrl(purpose, filters);
  const [note, setNote] = useState({ url: '', text: '' });
  const shownNote = note.url === url ? note.text : '';
  useAnnounce(shownNote);

  return (
    <View style={styles.summary}>
      {/* The two buttons take a second line only when the words do not fit beside them. */}
      <View style={[styles.line, isTight && styles.tightLine]}>
        <Text
          style={[countStyle, styles.status, { color: c.ink }]}
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
        >
          {status}
        </Text>
        <View style={[styles.links, isTight && styles.tightLinks]}>
          <BarButton
            size="line"
            label={SORT_SHORT[filters.sort]}
            trailingIcon="chevronDown"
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
  longCount: { fontFamily: fonts.bold, letterSpacing: -0.48 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, maxWidth: '100%' },
  tightLine: { columnGap: 4 },
  tightLinks: { columnGap: 6 },
});
